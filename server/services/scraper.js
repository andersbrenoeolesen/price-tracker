import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';

const TITLE_SELECTORS = [
  'h1[itemprop="name"]',
  'h1.product-title',
  'h1[data-testid="product-title"]',
  '.product-name h1',
  '#productTitle',
  'h1[class*="title"]',
  'h1',
];

function parsePrice(priceStr) {
  if (!priceStr) return null;
  const normalized = priceStr.replace(/[^\d.,]/g, '').replace(',', '.');
  const match = normalized.match(/[\d.]+/);
  return match ? parseFloat(match[0]) : null;
}

function extractPrice(html) {
  const $ = cheerio.load(html);
  
  // Try JSON-LD structured data first
  const jsonLdScripts = $('script[type="application/ld+json"]');
  for (const script of jsonLdScripts) {
    try {
      const data = JSON.parse($(script).html());
      if (data.offers?.price) return parsePrice(data.offers.price);
      if (data['@type'] === 'Product' && data.offers?.lowPrice) return parsePrice(data.offers.lowPrice);
      if (Array.isArray(data)) {
        for (const item of data) {
          if (item.offers?.price) return parsePrice(item.offers.price);
        }
      }
    } catch (e) {}
  }
  
  // Try meta tags
  const metaPrice = $('meta[property="product:price:amount"]').attr('content') ||
                    $('meta[property="og:price:amount"]').attr('content') ||
                    $('meta[itemprop="price"]').attr('content');
  if (metaPrice) {
    const price = parsePrice(metaPrice);
    if (price && price > 0) return price;
  }
  
  // Try specific price element selectors (most specific first)
  const priceSelectors = [
    '[itemprop="price"]',
    '.product-price',
    '.price-current',
    '.price--main',
    '[data-price]',
    '[class*="price"]:not([class*="old"]):not([class*="was"]):not([class*="original"])',
    '[id*="price"]',
  ];
  
  for (const selector of priceSelectors) {
    const elements = $(selector);
    for (const el of elements) {
      const text = $(el).text().trim();
      const price = parsePrice(text);
      if (price && price > 0 && price < 100000) {
        return price;
      }
    }
  }
  
  return null;
}

function extractTitle(html) {
  const $ = cheerio.load(html);
  
  for (const selector of TITLE_SELECTORS) {
    const title = $(selector).first().text().trim();
    if (title && title.length > 3 && title.length < 500) {
      return title;
    }
  }
  
  const ogTitle = $('meta[property="og:title"]').attr('content');
  if (ogTitle) return ogTitle;
  
  return $('title').text().trim();
}

function detectCurrency(html) {
  const text = cheerio.load(html)('body').text();
  if (text.includes('DKK') || text.includes('kr.') || text.includes('kroner')) {
    return 'DKK';
  }
  if (text.includes('EUR') || text.includes('€')) return 'EUR';
  if (text.includes('USD') || text.includes('$')) return 'USD';
  if (text.includes('GBP') || text.includes('£')) return 'GBP';
  return 'DKK';
}

export async function scrapePrice(url) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
    await page.setExtraHTTPHeaders({
      'Accept-Language': 'da-DK,da;q=0.9,en;q=0.8',
    });
    
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    const html = await page.content();
    const price = extractPrice(html);
    const title = extractTitle(html);
    const currency = detectCurrency(html);

    await browser.close();
    
    return { price, title, currency };
  } catch (error) {
    await browser.close();
    throw new Error(`Scraping failed: ${error.message}`);
  }
}
