// Shared Indian city normalization & address-to-city extraction covering 140+ major Indian cities

const CITY_ALIASES = new Map([
  ['bombay', 'Mumbai'],
  ['greater mumbai', 'Mumbai'],
  ['madras', 'Chennai'],
  ['calcutta', 'Kolkata'],
  ['bangalore', 'Bengaluru'],
  ['bangalore urban', 'Bengaluru'],
  ['gurgaon', 'Gurugram'],
  ['allahabad', 'Prayagraj'],
  ['gauhati', 'Guwahati'],
  ['trivandrum', 'Thiruvananthapuram'],
  ['cochin', 'Kochi'],
  ['ernakulam', 'Kochi'],
  ['poona', 'Pune'],
  ['baroda', 'Vadodara'],
  ['benares', 'Varanasi'],
  ['banaras', 'Varanasi'],
  ['cawnpore', 'Kanpur'],
  ['mysore', 'Mysuru'],
  ['mangalore', 'Mangaluru'],
  ['belgaum', 'Belagavi'],
  ['shimoga', 'Shivamogga'],
  ['hubli', 'Hubballi'],
  ['hubli-dharwad', 'Hubballi-Dharwad'],
  ['gulbarga', 'Kalaburagi'],
  ['bellary', 'Ballari'],
  ['bijapur', 'Vijayapura'],
  ['trichinopoly', 'Tiruchirappalli'],
  ['trichy', 'Tiruchirappalli'],
  ['pondicherry', 'Puducherry'],
  ['calicut', 'Kozhikode'],
  ['alleppey', 'Alappuzha'],
  ['quilon', 'Kollam'],
  ['palghat', 'Palakkad'],
  ['trichur', 'Thrissur'],
  ['cannanore', 'Kannur'],
  ['jullundur', 'Jalandhar'],
  ['simla', 'Shimla'],
  ['panjim', 'Panaji'],
  ['gauhati-i', 'Guwahati'],
  ['n. delhi', 'New Delhi'],
  ['n.d.', 'New Delhi'],
  ['n.d', 'New Delhi'],
  ['new delhi.', 'New Delhi'],
  ['delhi', 'New Delhi'],
  ['old delhi', 'Delhi'],
  ['vizag', 'Visakhapatnam'],
  ['waltair', 'Visakhapatnam'],
  ['secunderabad', 'Hyderabad'],
  ['bezwada', 'Vijayawada'],
  ['cuttack.', 'Cuttack'],
  ['gauhati', 'Guwahati']
]);

// Non-city state/country/region labels to filter out when picking a primary city
const NON_CITY_LABELS = new Set([
  'india', 'british india', 'republic of india', 'maharashtra', 'kerala', 'karnataka',
  'tamil nadu', 'andhra pradesh', 'telangana', 'uttar pradesh', 'madhya pradesh',
  'west bengal', 'gujarat', 'rajasthan', 'punjab', 'haryana', 'bihar', 'odisha',
  'assam', 'jharkhand', 'chhattisgarh', 'uttarakhand', 'himachal pradesh', 'goa',
  'tripura', 'meghalaya', 'manipur', 'nagaland', 'mizoram', 'arunachal pradesh',
  'sikkim', 'jammu and kashmir', 'ladakh', 'delhi', 'union territory'
]);

export const MAJOR_INDIAN_CITIES = [
  'New Delhi', 'Mumbai', 'Bengaluru', 'Chennai', 'Kolkata', 'Hyderabad', 'Pune', 'Ahmedabad',
  'Jaipur', 'Surat', 'Lucknow', 'Kanpur', 'Nagpur', 'Indore', 'Thane', 'Bhopal',
  'Visakhapatnam', 'Patna', 'Vadodara', 'Ghaziabad', 'Ludhiana', 'Agra', 'Nashik', 'Faridabad',
  'Meerut', 'Rajkot', 'Varanasi', 'Srinagar', 'Aurangabad', 'Dhanbad', 'Amritsar', 'Navi Mumbai',
  'Prayagraj', 'Howrah', 'Ranchi', 'Jabalpur', 'Gwalior', 'Coimbatore', 'Vijayawada', 'Jodhpur',
  'Madurai', 'Raipur', 'Kota', 'Guwahati', 'Chandigarh', 'Solapur', 'Hubballi', 'Mysuru',
  'Tiruchirappalli', 'Bareilly', 'Aligarh', 'Tiruppur', 'Gurugram', 'Moradabad', 'Jalandhar', 'Bhubaneswar',
  'Salem', 'Warangal', 'Guntur', 'Bhiwandi', 'Saharanpur', 'Gorakhpur', 'Bikaner', 'Amravati',
  'Noida', 'Jamshedpur', 'Bhilai', 'Cuttack', 'Firozabad', 'Kochi', 'Nellore', 'Bhavnagar',
  'Dehradun', 'Durgapur', 'Asansol', 'Rourkela', 'Nanded', 'Kolhapur', 'Ajmer', 'Akola',
  'Kalaburagi', 'Jamnagar', 'Ujjain', 'Siliguri', 'Jhansi', 'Ulhasnagar', 'Jammu', 'Sangli',
  'Mangaluru', 'Erode', 'Belagavi', 'Tirunelveli', 'Malegaon', 'Gaya', 'Jalgaon', 'Udaipur',
  'Thiruvananthapuram', 'Puducherry', 'Kozhikode', 'Thrissur', 'Kollam', 'Alappuzha', 'Palakkad', 'Kannur',
  'Shimla', 'Panaji', 'Imphal', 'Shillong', 'Agartala', 'Aizawl', 'Gangtok', 'Kohima',
  'Itanagar', 'Bilaspur', 'Rohtak', 'Panipat', 'Karnal', 'Hisar', 'Ambala', 'Panchkula',
  'Patiala', 'Bathinda', 'Muzaffarpur', 'Darbhanga', 'Bhagalpur', 'Purnia', 'Bokaro', 'Deoghar',
  'Sambalpur', 'Puri', 'Berhampur', 'Tirupati', 'Kakinada', 'Rajahmundry', 'Kurnool', 'Kadapa',
  'Nizamabad', 'Karimnagar', 'Khammam', 'Vellore', 'Thanjavur', 'Thoothukudi', 'Dindigul', 'Nagercoil',
  'Shivamogga', 'Tumakuru', 'Davanagere', 'Ballari', 'Udupi', 'Manipal', 'Aluva', 'Kottayam',
  'Kharagpur', 'Bardhaman', 'Malda', 'Haldia', 'Mathura', 'Aligarh', 'Firozabad', 'Muzaffarnagar',
  'Roorkee', 'Haldwani', 'Haridwar', 'Rishikesh', 'Rewa', 'Satna', 'Sagar', 'Ratlam',
  'Gandhinagar', 'Anand', 'Nadiad', 'Junagadh', 'Porbandar', 'Vapi', 'Navsari', 'Valsad',
  'Dibrugarh', 'Silchar', 'Jorhat', 'Tezpur', 'Mohali', 'Zirakpur', 'Greater Noida', 'Dwarka'
];

export function normalizeCityName(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^(Ward No\.\s*\d+,?\s*)/i, '')
    .replace(/\s+(Municipal Corporation|Metropolitan Area|Cantonment|tehsil|taluk|subdistrict|division)$/i, '')
    .replace(/\s+district$/i, '')
    .replace(/[-–]\s*\d{1,6}$/, '')
    .replace(/[.,;]+$/, '')
    .trim();

  if (!s || s.length < 2 || /^\d+$/.test(s)) return null;
  const lower = s.toLowerCase();
  if (CITY_ALIASES.has(lower)) {
    return CITY_ALIASES.get(lower);
  }
  if (NON_CITY_LABELS.has(lower)) {
    return null;
  }
  return s;
}

export function extractCityFromAddress(address) {
  if (!address || typeof address !== 'string') return null;
  const lower = address.toLowerCase();

  // First check known aliases & major Indian cities (longest match first)
  const candidates = [
    ...Array.from(CITY_ALIASES.keys()),
    ...MAJOR_INDIAN_CITIES.map(c => c.toLowerCase())
  ].sort((a, b) => b.length - a.length);

  for (const cand of candidates) {
    // Avoid matching inside unrelated words
    const escaped = cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[\\s,\\-–/:])${escaped}(?:$|[\\s,\\-–/.0-9])`, 'i');
    if (re.test(lower)) {
      if (CITY_ALIASES.has(cand)) return CITY_ALIASES.get(cand);
      const exact = MAJOR_INDIAN_CITIES.find(c => c.toLowerCase() === cand);
      if (exact) return exact;
    }
  }
  return null;
}
