const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';

const CATEGORY_KEYWORDS = [
  ['Wi-Fi', ['wifi', 'wi-fi', 'internet', 'router', 'network', 'lan', 'dns']],
  ['Electricity', ['electric', 'spark', 'switchboard', 'power', 'fan', 'light', 'ac', 'wire', 'mcb']],
  ['Water', ['water', 'pipe', 'tap', 'leak', 'drain', 'cooler', 'flush', 'geyser']],
  ['Library', ['library', 'book', 'opac', 'reading hall', 'journal', 'barcode']],
  ['Cleanliness', ['clean', 'garbage', 'trash', 'dirty', 'smell', 'washroom', 'toilet', 'dust']],
  ['Hostel', ['hostel', 'room', 'bed', 'mattress', 'almirah', 'mess', 'door', 'window']],
];

const HIGH_PRIORITY_KEYWORDS = [
  'spark',
  'short circuit',
  'fire',
  'shock',
  'live wire',
  'burst',
  'flood',
  'no water',
  'emergency',
  'outage',
];

function fallbackPredict(title, description) {
  const combined = `${title || ''} ${description || ''}`.toLowerCase();

  let category = 'Hostel';
  for (const [label, words] of CATEGORY_KEYWORDS) {
    if (words.some((w) => combined.includes(w))) {
      category = label;
      break;
    }
  }

  const isHigh = HIGH_PRIORITY_KEYWORDS.some((w) => combined.includes(w));
  return {
    category,
    category_confidence: 0.6,
    priority: isHigh ? 'High' : 'Medium',
    priority_confidence: 0.6,
    priority_source: 'fallback',
  };
}

async function predictComplaint(title, description) {
  try {
    const response = await fetch(`${ML_SERVICE_URL}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description }),
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      throw new Error(`ML service returned ${response.status}`);
    }

    return await response.json();
  } catch (err) {
    console.warn(`ML service unavailable (${err.message}); using fallback classifier.`);
    return fallbackPredict(title, description);
  }
}

module.exports = { predictComplaint, fallbackPredict };
