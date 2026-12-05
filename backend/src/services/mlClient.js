const RAW_ML_SERVICE_URL = (process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').trim().replace(/\/+$/, '');
const ML_SERVICE_URL = /^https?:\/\//i.test(RAW_ML_SERVICE_URL)
  ? RAW_ML_SERVICE_URL
  : `http://${RAW_ML_SERVICE_URL}`;

const TYPO_MAP = {
  'wi-fi': 'wifi',
  'wi fi': 'wifi',
  'wify': 'wifi',
  'wfi': 'wifi',
  'intenet': 'internet',
  'netwrk': 'network',
  'clg': 'college',
  'faver': 'fever',
  'fevar': 'fever',
  'brething': 'breathing',
  'unconsicous': 'unconscious',
  'unconsious': 'unconscious',
  'unconcious': 'unconscious',
  'bleading': 'bleeding',
  'elavator': 'elevator',
  'hostle': 'hostel',
  'washrom': 'washroom',
  'strangr': 'stranger',
  'intrudr': 'intruder',
  'securty': 'security',
  'harasment': 'harassment',
  'emergncy': 'emergency',
  'airconditioner': 'air conditioner',
};

function cleanFallbackText(text) {
  let out = String(text || '').toLowerCase();
  for (const [wrong, right] of Object.entries(TYPO_MAP)) {
    const escaped = wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'g'), right);
  }
  return out.replace(/\s+/g, ' ').trim();
}

const DEPARTMENT_KEYWORDS = [
  [
    'Medical Department',
    [
      'medical', 'doctor', 'clinic', 'infirmary', 'ambulance', 'unconscious', 'fainted',
      'bleeding', 'breathing', 'asthma', 'seizure', 'chest pain', 'fracture', 'fever',
      'vomiting', 'vomit', 'pain', 'injury', 'burn', 'first aid', 'unwell', 'sick',
      'feeling sick', 'not feeling well', 'dizzy', 'dizziness', 'nausea', 'headache',
      'weakness', 'ill', 'period', 'periods', 'menstrual', 'cramps', 'sanitary pad',
      'sanitary pads',
    ],
  ],
  ['Fire Department', ['fire', 'smoke', 'flames', 'burning', 'fire alarm', 'fire extinguisher', 'smoke detector', 'gas leak']],
  ['Security Department', ['security', 'fight', 'fights', 'fighting', 'unknown person', 'outsider', 'intruder', 'stranger', 'trespass', 'trespassing', 'ragging', 'harassment', 'theft', 'stolen', 'cctv', 'guard', 'quarrel', 'assault']],
  ['IT Department', ['wifi', 'internet', 'router', 'network', 'lan', 'dns', 'erp', 'server', 'ethernet', 'computer', 'firewall']],
  ['Electrical Department', ['electric', 'electricity', 'spark', 'sparking', 'short circuit', 'switchboard', 'power', 'fan', 'light', 'wire', 'mcb', 'bulb', 'floodlight']],
  ['Civil Department', ['water', 'pipe', 'tap', 'leak', 'leaking', 'leakage', 'drain', 'sewage', 'flush', 'roof', 'plaster']],
  ['Mechanical Department', ['lift', 'elevator', 'compressor', 'lathe', 'boiler', 'generator', 'motor', 'pump']],
  ['Transport Department', ['bus', 'shuttle', 'parking', 'driver', 'tire', 'route', 'vehicle']],
  ['Library Department', ['library', 'book', 'books', 'opac', 'reading hall', 'journal', 'barcode']],
  ['Hostel Department', ['hostel', 'dorm', 'almirah', 'mattress', 'mess', 'warden', 'bunk bed']],
  ['Sanitation & Cleanliness', ['clean', 'garbage', 'trash', 'dirty', 'smell', 'washroom', 'toilet', 'dust', 'mosquito']],
  ['Maintenance Department', ['ac', 'air conditioner', 'air conditioning', 'tile', 'tiles', 'chair', 'bench', 'desk', 'door', 'window', 'podium', 'whiteboard', 'lock', 'hinge', 'classroom']],
];

const SANITATION_DISPOSAL_HINTS = ['bin', 'disposal', 'overflowing', 'garbage', 'trash', 'washroom', 'toilet'];

function hasKeyword(text, word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`).test(text);
}

function anyKeyword(text, words) {
  return words.some((w) => hasKeyword(text, w));
}

const CRITICAL_MEDICAL_KEYWORDS = [
  'unconscious',
  'not waking',
  'not breathing',
  'breathing difficulty',
  'severe breathing',
  'asthma attack',
  'heavy bleeding',
  'severe bleeding',
  'chest pain',
  'cardiac',
  'seizure',
  'epileptic',
  'fainted',
  'collapsed',
  'fracture',
  'broken collarbone',
  'choking',
  'head injury',
  'anaphylactic',
  'throat swelling',
  'snake bite',
  'electric shock burn',
  'vomiting blood',
  'electrocuted',
  'ambulance',
];

const HIGH_KEYWORDS = [
  'spark',
  'sparking',
  'short circuit',
  'fire',
  'smoke',
  'electric shock',
  'live wire',
  'live wires',
  'burst',
  'flood',
  'flooding',
  'sewage',
  'no water',
  'emergency',
  'urgent',
  'outage',
  'high fever',
  'severe pain',
  'stuck inside',
  'fight',
  'fights',
  'fighting',
  'unknown person',
  'stranger',
  'intruder',
  'outsider',
  'trespass',
  'trespassing',
  'assault',
  'ragging',
  'harassment',
  'stolen',
  'theft',
];

function fallbackPredict(title, description, isEmergency = false, location = '') {
  const combined = cleanFallbackText(`${title || ''} ${description || ''}`);
  const locLower = cleanFallbackText(location);

  if (isEmergency) {
    return {
      department: 'Medical Department',
      category: 'Medical Department',
      category_confidence: 1.0,
      classification_source: 'user_emergency',
      department_confident: true,
      priority: 'Critical',
      priority_confidence: 1.0,
      priority_source: 'user_emergency',
    };
  }

  if (anyKeyword(combined, CRITICAL_MEDICAL_KEYWORDS)) {
    return {
      department: 'Medical Department',
      category: 'Medical Department',
      category_confidence: 0.92,
      classification_source: 'fallback',
      department_confident: false,
      priority: 'Critical',
      priority_confidence: 0.9,
      priority_source: 'fallback',
    };
  }

  let department = 'Maintenance Department';
  if (
    anyKeyword(combined, ['sanitary pad', 'sanitary pads', 'period', 'periods', 'menstrual']) &&
    !anyKeyword(combined, SANITATION_DISPOSAL_HINTS)
  ) {
    department = 'Medical Department';
  } else {
    for (const [label, words] of DEPARTMENT_KEYWORDS) {
      if (anyKeyword(combined, words)) {
        department = label;
        break;
      }
    }
  }

  const residentialFixtures = [
    'fan', 'table', 'chair', 'bed', 'mattress', 'almirah', 'cupboard',
    'curtain', 'wardrobe', 'door', 'latch', 'lock', 'window', 'mirror', 'room',
  ];
  if (
    /\b(hostel|wing)\b/.test(locLower) &&
    (department === 'Maintenance Department' || department === 'Electrical Department')
  ) {
    const isFixture = anyKeyword(combined, residentialFixtures);
    const isAc = hasKeyword(combined, 'ac') || hasKeyword(combined, 'air conditioner');
    if (isFixture && !isAc) {
      department = 'Hostel Department';
    }
  } else if (/\bacademic\b/.test(locLower) && department === 'Hostel Department') {
    department = anyKeyword(combined, ['fan', 'light', 'bulb', 'switch', 'switchboard', 'power', 'socket'])
      ? 'Electrical Department'
      : 'Maintenance Department';
  }

  const isHigh = anyKeyword(combined, HIGH_KEYWORDS);
  return {
    department,
    category: department,
    category_confidence: 0.55,
    classification_source: 'fallback',
    department_confident: false,
    priority: isHigh ? 'High' : 'Medium',
    priority_confidence: 0.55,
    priority_source: 'fallback',
  };
}

async function predictComplaint(title, description, isEmergency = false, location = '') {
  try {
    const response = await fetch(`${ML_SERVICE_URL}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description,
        location: location || '',
        is_emergency: Boolean(isEmergency),
      }),
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      throw new Error(`ML service returned ${response.status}`);
    }

    const result = await response.json();
    return {
      ...result,
      department: result.department || result.category,
      category: result.department || result.category,
    };
  } catch (err) {
    console.warn(`ML service unavailable (${err.message}); using fallback classifier.`);
    return fallbackPredict(title, description, isEmergency, location);
  }
}

async function fetchMlMetrics() {
  try {
    const response = await fetch(`${ML_SERVICE_URL}/metrics`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch (_err) {
    return null;
  }
}

module.exports = { predictComplaint, fetchMlMetrics };
