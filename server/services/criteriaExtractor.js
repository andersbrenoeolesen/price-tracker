import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';

// Common patterns for different criteria types
const CRITERIA_PATTERNS = {
  weight: [
    /(\d+(?:[.,]\d+)?)\s*(?:g|gram|grams)/i,
    /(\d+(?:[.,]\d+)?)\s*(?:kg|kilogram|kilograms)/i,
    /(?:weight|netto|indhold)[:\s]*(\d+(?:[.,]\d+)?)\s*(?:g|kg)/i,
  ],
  protein: [
    /(\d+(?:[.,]\d+)?)\s*(?:g|gram)?\s*(?:protein)/i,
    /protein[:\s]*(\d+(?:[.,]\d+)?)\s*(?:g|gram)?/i,
    /(\d+(?:[.,]\d+)?)\s*(?:g|gram)?\s*protein\s*(?:per|\/)\s*100\s*g/i,
  ],
  calories: [
    /(\d+(?:[.,]\d+)?)\s*(?:kcal|cal|calories|kalorier)/i,
    /(?:kcal|cal|calories|kalorier)[:\s]*(\d+(?:[.,]\d+)?)/i,
    /energi[:\s]*(\d+(?:[.,]\d+)?)\s*(?:kJ|kcal)/i,
  ],
  quantity: [
    /(\d+)\s*(?:stk|pieces|pcs|capsules|tablets)/i,
    /(\d+)\s*x\s*\d+/i,
    /(?:antal|quantity)[:\s]*(\d+)/i,
  ],
};

export async function extractCriteria(url, criteria) {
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
    const $ = cheerio.load(html);
    const bodyText = $('body').text();

    const extracted = {};

    for (const criterion of criteria) {
      const value = extractCriterion(bodyText, $, criterion.name);
      if (value !== null) {
        extracted[criterion.id] = {
          value,
          auto_extracted: true,
        };
      }
    }

    return extracted;
  } finally {
    await browser.close();
  }
}

function extractCriterion(bodyText, $, criterionName) {
  const lowerName = criterionName.toLowerCase();

  // Determine which pattern set to use based on criterion name
  let patterns = [];
  
  if (lowerName.includes('weight') || lowerName.includes('vægt') || lowerName.includes('indhold')) {
    patterns = CRITERIA_PATTERNS.weight;
  } else if (lowerName.includes('protein')) {
    patterns = CRITERIA_PATTERNS.protein;
  } else if (lowerName.includes('calor') || lowerName.includes('kcal') || lowerName.includes('kalori')) {
    patterns = CRITERIA_PATTERNS.calories;
  } else if (lowerName.includes('quantity') || lowerName.includes('antal') || lowerName.includes('stk')) {
    patterns = CRITERIA_PATTERNS.quantity;
  }

  // Try to extract using patterns
  for (const pattern of patterns) {
    const match = bodyText.match(pattern);
    if (match) {
      const value = parseFloat(match[1].replace(',', '.'));
      if (!isNaN(value)) {
        // Convert kg to grams if needed
        if (pattern.source.includes('kg') && !lowerName.includes('kg')) {
          return value * 1000;
        }
        return value;
      }
    }
  }

  // Try to find in structured data
  const jsonLdScripts = $('script[type="application/ld+json"]');
  for (const script of jsonLdScripts) {
    try {
      const data = JSON.parse($(script).html());
      const value = extractFromStructuredData(data, lowerName);
      if (value !== null) return value;
    } catch (e) {}
  }

  return null;
}

function extractFromStructuredData(data, criterionName) {
  if (Array.isArray(data)) {
    for (const item of data) {
      const result = extractFromStructuredData(item, criterionName);
      if (result !== null) return result;
    }
    return null;
  }

  if (typeof data !== 'object' || data === null) return null;

  // Check for weight
  if (criterionName.includes('weight') || criterionName.includes('vægt')) {
    if (data.weight) {
      const value = parseFloat(data.weight);
      if (!isNaN(value)) return value;
    }
    if (data.netWeight) {
      const value = parseFloat(data.netWeight);
      if (!isNaN(value)) return value;
    }
  }

  // Check nested objects
  for (const key of Object.keys(data)) {
    const result = extractFromStructuredData(data[key], criterionName);
    if (result !== null) return result;
  }

  return null;
}

export async function extractCriteriaFromMultipleUrls(urls, criteria) {
  const results = {};
  
  for (const url of urls) {
    try {
      const extracted = await extractCriteria(url, criteria);
      results[url] = extracted;
    } catch (error) {
      console.error(`Failed to extract criteria from ${url}:`, error.message);
      results[url] = {};
    }
  }

  return results;
}
