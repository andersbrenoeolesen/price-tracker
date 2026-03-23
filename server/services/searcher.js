import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';
import { all } from '../db/init.js';

export async function searchSites(searchTerm, categoryId = null) {
  const sites = all('SELECT * FROM site_sources WHERE enabled = 1');
  const results = [];
  
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    for (const site of sites) {
      try {
        const siteResults = await searchSite(browser, site, searchTerm);
        results.push(...siteResults.map(r => ({ ...r, source: site.name, source_id: site.id })));
      } catch (error) {
        console.error(`Failed to search ${site.name}:`, error.message);
      }
    }
  } finally {
    await browser.close();
  }

  // Limit to 3-5 results per site
  const limitedResults = [];
  const siteCounts = {};
  
  for (const result of results) {
    const count = siteCounts[result.source_id] || 0;
    if (count < 5) {
      limitedResults.push(result);
      siteCounts[result.source_id] = count + 1;
    }
  }

  return limitedResults;
}

async function searchSite(browser, site, searchTerm) {
  const page = await browser.newPage();
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
  await page.setExtraHTTPHeaders({
    'Accept-Language': 'da-DK,da;q=0.9,en;q=0.8',
  });

  try {
    // Build search URL based on site
    let searchUrl;
    if (site.id === 'bulk') {
      searchUrl = `https://www.bulk.com/dk/search?q=${encodeURIComponent(searchTerm)}`;
    } else if (site.id === 'bodylab') {
      searchUrl = `https://www.bodylab.dk/shop/cms-search.html?Keyword=${encodeURIComponent(searchTerm)}`;
    } else if (site.id === 'fitnessnord') {
      searchUrl = `https://www.fitnessnord.com/catalogsearch/result/?q=${encodeURIComponent(searchTerm)}`;
    } else {
      searchUrl = site.base_url + site.search_path.replace('{query}', encodeURIComponent(searchTerm));
    }
    
    console.log(`Searching ${site.name}: ${searchUrl}`);
    
    await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 30000 });
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    const html = await page.content();
    const $ = cheerio.load(html);
    
    const products = [];
    const seenUrls = new Set();
    
    // Site-specific selectors
    if (site.id === 'bulk') {
      // Bulk: Look for /dk/products/ links
      $('a[href*="/dk/products/"]').each((i, el) => {
        const href = $(el).attr('href');
        if (!href || seenUrls.has(href)) return;
        
        // Make absolute URL
        let url = href;
        if (href.startsWith('/')) {
          url = 'https://www.bulk.com' + href;
        }
        
        // Skip if not a real product page
        if (!url.includes('/dk/products/')) return;
        
        seenUrls.add(url);
        
        // Try to get title from parent
        const container = $(el).closest('[class*="product"], [class*="item"], li');
        let title = container.find('h2, h3, h4, [class*="title"], [class*="name"]').first().text().trim();
        if (!title) {
          title = $(el).text().trim();
        }
        
        // Filter: title must contain at least one search term word
        const searchWords = searchTerm.toLowerCase().split(/\s+/);
        const titleLower = title.toLowerCase();
        const matchesSearch = searchWords.some(word => titleLower.includes(word));
        
        // Skip if title doesn't match search or is too short/long
        if (title && title.length > 3 && title.length < 200 && matchesSearch && !title.match(/^(dk|cz|at|ch|de|eu|uk|ie|es|fr)$/i)) {
          products.push({ url, title });
        }
      });
    } else if (site.id === 'fitnessnord') {
      // FitnessNord: Look for product links
      $('.item a, .product-item a, a[href*="fitnessnord.com/"]').each((i, el) => {
        const href = $(el).attr('href');
        if (!href || seenUrls.has(href) || href.includes('javascript:')) return;
        
        // Skip non-product pages
        if (href.includes('catalogsearch') || href.includes('page=') || 
            href.includes('flash-sale') || href.includes('brands') ||
            href.includes('newsletter') || href.includes('account')) return;
        
        // Must be a product URL (contains a product slug pattern)
        const urlParts = href.split('/');
        const lastPart = urlParts[urlParts.length - 1] || urlParts[urlParts.length - 2];
        if (!lastPart || lastPart.length < 5 || lastPart.includes('.')) return;
        
        seenUrls.add(href);
        
        const title = $(el).text().trim();
        
        // Filter: title must contain at least one search term word
        const searchWords = searchTerm.toLowerCase().split(/\s+/);
        const titleLower = title.toLowerCase();
        const matchesSearch = searchWords.some(word => titleLower.includes(word));
        
        if (title && title.length > 3 && title.length < 200 && matchesSearch) {
          products.push({ url: href, title });
        }
      });
    } else if (site.id === 'bodylab') {
      // Bodylab: Look for product links
      $('a[href*="/shop/"]').each((i, el) => {
        const href = $(el).attr('href');
        if (!href || seenUrls.has(href)) return;
        
        // Skip non-product links
        if (href.includes('basket') || href.includes('search') || 
            href.includes('category') || href.includes('frontpage')) return;
        
        let url = href;
        if (href.startsWith('/')) {
          url = 'https://www.bodylab.dk' + href;
        }
        
        seenUrls.add(url);
        
        const title = $(el).text().trim();
        
        // Filter: title must contain at least one search term word
        const searchWords = searchTerm.toLowerCase().split(/\s+/);
        const titleLower = title.toLowerCase();
        const matchesSearch = searchWords.some(word => titleLower.includes(word));
        
        if (title && title.length > 3 && title.length < 200 && matchesSearch) {
          products.push({ url, title });
        }
      });
    } else {
      // Generic fallback
      $('a[href*="/product"], a[href*="/products"]').each((i, el) => {
        const href = $(el).attr('href');
        if (!href || seenUrls.has(href)) return;
        
        let url = href;
        if (href.startsWith('/')) {
          url = site.base_url + href;
        }
        
        seenUrls.add(url);
        
        const title = $(el).text().trim();
        
        // Filter: title must contain at least one search term word
        const searchWords = searchTerm.toLowerCase().split(/\s+/);
        const titleLower = title.toLowerCase();
        const matchesSearch = searchWords.some(word => titleLower.includes(word));
        
        if (title && title.length > 3 && title.length < 200 && matchesSearch) {
          products.push({ url, title });
        }
      });
    }
    
    return products.slice(0, 5);
  } finally {
    await page.close();
  }
}

export async function searchAndScrape(searchTerm, categoryId = null) {
  const searchResults = await searchSites(searchTerm, categoryId);
  
  // Scrape each result for detailed info
  const { scrapePrice } = await import('./scraper.js');
  const detailedResults = [];
  
  for (const result of searchResults.slice(0, 10)) { // Limit to 10 total
    try {
      const scraped = await scrapePrice(result.url);
      detailedResults.push({
        ...result,
        ...scraped,
      });
    } catch (error) {
      console.error(`Failed to scrape ${result.url}:`, error.message);
    }
  }
  
  return detailedResults;
}
