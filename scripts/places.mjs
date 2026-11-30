// Coordinates used to work out great-circle miles. Add a city here to let its deals through.
export const FLORIDA = {
  'orlando': { code: 'MCO', lat: 28.4294, lon: -81.309, home: true },
  'tampa': { code: 'TPA', lat: 27.9755, lon: -82.5332, home: true },
  'sanford': { code: 'SFB', lat: 28.7776, lon: -81.2375, home: false, getThere: 'About 45 minutes by car from Orlando' },
  'st. petersburg': { code: 'PIE', lat: 27.9102, lon: -82.6874, home: false, getThere: 'About 30 minutes by car from Tampa' },
  'miami': { code: 'MIA', lat: 25.7959, lon: -80.287, home: false, getThere: 'Drive (about 3.5 hours from MCO, 4 from TPA) or Brightline train from Orlando' },
  'fort lauderdale': { code: 'FLL', lat: 26.0726, lon: -80.1527, home: false, getThere: 'Drive (about 3 hours from MCO, 4 from TPA) or Brightline train from Orlando' },
  'ft. lauderdale': { code: 'FLL', lat: 26.0726, lon: -80.1527, home: false, getThere: 'Drive (about 3 hours from MCO, 4 from TPA) or Brightline train from Orlando' }
};

export const DESTINATIONS = {
  // Europe
  'london': [51.47, -0.4543], 'dublin': [53.4213, -6.2701], 'edinburgh': [55.95, -3.3725], 'glasgow': [55.8719, -4.4331],
  'manchester': [53.3537, -2.275], 'paris': [49.0097, 2.5479], 'nice': [43.6584, 7.2159], 'lyon': [45.7256, 5.0811],
  'amsterdam': [52.3105, 4.7683], 'brussels': [50.901, 4.4844], 'frankfurt': [50.0379, 8.5622], 'munich': [48.3538, 11.7861],
  'berlin': [52.3667, 13.5033], 'hamburg': [53.6304, 9.9882], 'dusseldorf': [51.2895, 6.7668], 'zurich': [47.4647, 8.5492],
  'geneva': [46.2381, 6.109], 'vienna': [48.1103, 16.5697], 'prague': [50.1008, 14.26], 'budapest': [47.4369, 19.2556],
  'warsaw': [52.1657, 20.9671], 'krakow': [50.0777, 19.7848], 'copenhagen': [55.618, 12.656], 'stockholm': [59.6519, 17.9186],
  'oslo': [60.1939, 11.1004], 'bergen': [60.2934, 5.2181], 'helsinki': [60.3172, 24.9633], 'reykjavik': [63.985, -22.6056],
  'madrid': [40.4983, -3.5676], 'barcelona': [41.2974, 2.0833], 'malaga': [36.6749, -4.4991], 'seville': [37.418, -5.8931],
  'valencia': [39.4893, -0.4816], 'palma de mallorca': [39.5517, 2.7388], 'lisbon': [38.7742, -9.1342], 'porto': [41.2481, -8.6814],
  'rome': [41.8003, 12.2389], 'milan': [45.6306, 8.7281], 'venice': [45.5053, 12.3519], 'florence': [43.81, 11.2051],
  'naples': [40.886, 14.2908], 'bologna': [44.5354, 11.2887], 'athens': [37.9364, 23.9445], 'istanbul': [41.2753, 28.7519],
  'split': [43.5389, 16.298], 'dubrovnik': [42.5614, 18.2682], 'zagreb': [45.7429, 16.0688], 'bucharest': [44.5711, 26.085],
  'sofia': [42.6952, 23.4062], 'tallinn': [59.4133, 24.8328], 'riga': [56.9236, 23.9711], 'vilnius': [54.6341, 25.2858],
  // Africa and Middle East
  'marrakech': [31.6069, -8.0363], 'casablanca': [33.3675, -7.5898], 'cairo': [30.1219, 31.4056], 'cape town': [-33.9715, 18.6021],
  'johannesburg': [-26.1392, 28.246], 'nairobi': [-1.3192, 36.9278], 'accra': [5.6052, -0.1668], 'lagos': [6.5774, 3.3212],
  'dubai': [25.2532, 55.3657], 'abu dhabi': [24.433, 54.6511], 'doha': [25.2731, 51.6081], 'tel aviv': [32.0114, 34.8867],
  'amman': [31.7226, 35.9932],
  // Asia and Pacific
  'tokyo': [35.7647, 140.3864], 'osaka': [34.4347, 135.244], 'seoul': [37.4602, 126.4407], 'beijing': [40.0799, 116.6031],
  'shanghai': [31.1443, 121.8083], 'hong kong': [22.308, 113.9185], 'taipei': [25.0777, 121.2328], 'bangkok': [13.69, 100.7501],
  'phuket': [8.1132, 98.3169], 'singapore': [1.3644, 103.9915], 'kuala lumpur': [2.7456, 101.7099], 'manila': [14.5086, 121.0198],
  'ho chi minh city': [10.8188, 106.652], 'hanoi': [21.2212, 105.8072], 'bali': [-8.7482, 115.1672], 'denpasar': [-8.7482, 115.1672],
  'jakarta': [-6.1256, 106.6559], 'delhi': [28.5562, 77.1], 'new delhi': [28.5562, 77.1], 'mumbai': [19.0896, 72.8656],
  'bangalore': [13.1986, 77.7066], 'colombo': [7.1808, 79.8841], 'kathmandu': [27.6966, 85.3591], 'male': [4.1918, 73.5291],
  'sydney': [-33.9399, 151.1753], 'melbourne': [-37.669, 144.841], 'brisbane': [-27.3842, 153.1175], 'auckland': [-37.0082, 174.785],
  'nadi': [-17.7554, 177.4431], 'papeete': [-17.5537, -149.6073], 'tahiti': [-17.5537, -149.6073],
  // Hawaii and Alaska
  'honolulu': [21.3187, -157.9225], 'maui': [20.8986, -156.4305], 'kona': [19.7388, -156.0456], 'kauai': [21.976, -159.339],
  'hilo': [19.7203, -155.0485], 'anchorage': [61.1744, -149.9964], 'fairbanks': [64.8151, -147.8561],
  // US and Canada
  'new york': [40.6413, -73.7781], 'newark': [40.6895, -74.1745], 'boston': [42.3656, -71.0096], 'washington d.c.': [38.8512, -77.0402],
  'washington dc': [38.8512, -77.0402], 'washington': [38.8512, -77.0402], 'philadelphia': [39.8729, -75.2437], 'chicago': [41.9742, -87.9073],
  'dallas': [32.8998, -97.0403], 'houston': [29.9902, -95.3368], 'denver': [39.8561, -104.6737], 'las vegas': [36.084, -115.1537],
  'los angeles': [33.9416, -118.4085], 'san francisco': [37.6213, -122.379], 'san diego': [32.7338, -117.1933], 'seattle': [47.4502, -122.3088],
  'portland': [45.5898, -122.5951], 'phoenix': [33.4373, -112.0078], 'salt lake city': [40.7899, -111.9791], 'minneapolis': [44.8848, -93.2223],
  'detroit': [42.2162, -83.3554], 'atlanta': [33.6407, -84.4277], 'nashville': [36.1263, -86.6774], 'austin': [30.1975, -97.6664],
  'new orleans': [29.9911, -90.2592], 'toronto': [43.6777, -79.6248], 'montreal': [45.4706, -73.7408], 'vancouver': [49.1967, -123.1815],
  'calgary': [51.1215, -114.0076],
  // Mexico, Caribbean, Central and South America
  'cancun': [21.0365, -86.8771], 'mexico city': [19.4361, -99.0719], 'puerto vallarta': [20.6801, -105.2542], 'los cabos': [23.1518, -109.721],
  'cabo san lucas': [23.1518, -109.721], 'san jose del cabo': [23.1518, -109.721], 'guadalajara': [20.5218, -103.3111], 'cozumel': [20.5224, -86.9256],
  'san juan': [18.4394, -66.0018], 'punta cana': [18.5674, -68.3634], 'santo domingo': [18.4297, -69.6689], 'montego bay': [18.5037, -77.9134],
  'nassau': [25.039, -77.4662], 'aruba': [12.5014, -70.0152], 'curacao': [12.1889, -68.9598], 'st. thomas': [18.3373, -64.9734],
  'st. maarten': [18.041, -63.1089], 'barbados': [13.0746, -59.4925], 'st. lucia': [13.7332, -60.9526], 'grand cayman': [19.2928, -81.3577],
  'belize city': [17.5391, -88.3082], 'san jose': [9.9939, -84.2088], 'liberia': [10.5933, -85.5444], 'panama city': [9.0714, -79.3835],
  'guatemala city': [14.5833, -90.5275], 'san salvador': [13.4409, -89.0557], 'bogota': [4.7016, -74.1469], 'medellin': [6.1645, -75.4231],
  'cartagena': [10.4424, -75.513], 'quito': [-0.1292, -78.3575], 'lima': [-12.0219, -77.1143], 'cusco': [-13.5357, -71.9388],
  'santiago': [-33.393, -70.7858], 'buenos aires': [-34.8222, -58.5358], 'sao paulo': [-23.4356, -46.4731], 'rio de janeiro': [-22.81, -43.2506],
  'montevideo': [-34.8384, -56.0308]
};

export function milesBetween(a, b) {
  const rad = d => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
