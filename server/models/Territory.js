const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Territory = sequelize.define('Territory', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  countryName: {
    type: DataTypes.STRING,
    allowNull: false
  },
  adm1Code: {
    type: DataTypes.STRING,
    allowNull: true
  },
  coordinates: {
    type: DataTypes.JSON,
    defaultValue: { x: 0, y: 0 }
  },
  
  // Territory type and characteristics
  type: {
    type: DataTypes.ENUM('urban', 'rural', 'industrial', 'military', 'trading', 'resource'),
    defaultValue: 'urban'
  },
  
  // Territory status
  status: {
    type: DataTypes.ENUM('neutral', 'contested', 'controlled', 'ruined'),
    defaultValue: 'neutral'
  },
  
  // Resources and production as JSON
  resources: {
    type: DataTypes.JSON,
    defaultValue: {
      credits: 0,
      lumber: 0,
      supplies: 0,
      food: 0,
      technology: 0
    }
  },
  
  // Production rates (no energy - territories do not produce energy)
  production: {
    type: DataTypes.JSON,
    defaultValue: {
      credits: 18,
      lumber: 2,
      supplies: 2,
      food: 5,
      technology: 2
    }
  },
  
  // Population and demographics as JSON
  population: {
    type: DataTypes.JSON,
    defaultValue: {
      total: 1000,
      growth: 0.01,
      happiness: 50,
      loyalty: 50
    }
  },
  
  // Buildings as JSON
  buildings: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Political system as JSON
  government: {
    type: DataTypes.JSON,
    defaultValue: {
      type: 'democracy',
      president: null,
      ministers: [],
      council: [],
      laws: [],
      taxRate: 0.1
    }
  },
  
  // Military and defense as JSON
  military: {
    type: DataTypes.JSON,
    defaultValue: {
      defense: 10,
      troops: 0,
      maxTroops: 100,
      fortifications: 0,
      weapons: 0
    }
  },
  
  // Trade and economy as JSON
  economy: {
    type: DataTypes.JSON,
    defaultValue: {
      gdp: 1000,
      tradeRoutes: [],
      companies: []
    }
  },
  
  // Environmental factors as JSON
  environment: {
    type: DataTypes.JSON,
    defaultValue: {
      pollution: 0,
      radiation: 0,
      weather: 'clear'
    }
  },
  
  // Territory connections as JSON
  connections: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Events and history as JSON
  events: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Territory statistics as JSON
  stats: {
    type: DataTypes.JSON,
    defaultValue: {
      battlesWon: 0,
      battlesLost: 0,
      totalTrade: 0,
      electionsHeld: 0,
      disasters: 0
    }
  },
  
  // Last update timestamp
  lastUpdate: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  
  // Owner reference
  ownerId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },

  // Alliance mandate: when set, a portion of this territory's gathered output is shared with alliance members
  mandateAllianceId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },

  // When set, territory is collectively owned by this alliance (ownerId null; display name = alliance name)
  allianceOwnerId: {
    type: DataTypes.INTEGER,
    allowNull: true
  }
}, {
  timestamps: true
});

// Instance methods
Territory.prototype.getPower = function() {
  return this.military.defense + this.military.troops + (this.population.total * 0.1);
};

Territory.prototype.getWealth = function() {
  return this.resources.credits + (this.economy.gdp * 0.5) + (this.population.total * 2);
};

Territory.prototype.updateResources = function(hours = 1) {
  const res = this.resources || {};
  const prod = this.production || {};
  const pop = this.population || {};
  const happiness = Math.max(0, Math.min(100, pop.happiness || 50));
  const loyalty = Math.max(0, Math.min(100, pop.loyalty || 50));
  // More happiness/loyalty = more production (up to 2x at 100/100)
  const productionMultiplier = 1 + (happiness - 50) / 100 + (loyalty - 50) / 100;
  Object.keys(prod).forEach(resource => {
    if (resource === 'energy') return;
    const current = typeof res[resource] === 'number' ? res[resource] : 0;
    const add = (typeof prod[resource] === 'number' ? prod[resource] : 0) * hours * productionMultiplier;
    res[resource] = current + add;
  });
  this.resources = res;
  if (pop.total != null) {
    this.population.total = pop.total + pop.total * (pop.growth || 0.01) * hours;
  }
  this.lastUpdate = new Date();
  return this;
};

Territory.prototype.addBuilding = function(buildingType) {
  const building = {
    type: buildingType,
    level: 1,
    efficiency: 1.0,
    lastUpgrade: new Date(),
    workers: 0,
    maxWorkers: 10
  };
  
  this.buildings.push(building);
  return this;
};

Territory.prototype.upgradeBuilding = function(buildingIndex) {
  if (this.buildings[buildingIndex]) {
    this.buildings[buildingIndex].level += 1;
    this.buildings[buildingIndex].lastUpgrade = new Date();
    this.buildings[buildingIndex].maxWorkers += 5;
  }
  return this;
};

// Static method to seed countries and provinces
Territory.seedCountriesAndProvinces = async function() {
  const countryProvinces = {
    'United States': ['California', 'Texas', 'New York', 'Florida', 'Illinois', 'Pennsylvania', 'Ohio', 'Georgia', 'Michigan', 'North Carolina'],
    'Canada': ['Ontario', 'Quebec', 'British Columbia', 'Alberta', 'Manitoba', 'Saskatchewan', 'Nova Scotia', 'New Brunswick', 'Newfoundland', 'Prince Edward Island'],
    'Mexico': ['Mexico City', 'Jalisco', 'Veracruz', 'Puebla', 'Guanajuato', 'Chihuahua', 'Nuevo Leon', 'Michoacan', 'Oaxaca', 'Chiapas'],
    'Brazil': ['Sao Paulo', 'Rio de Janeiro', 'Bahia', 'Minas Gerais', 'Rio Grande do Sul', 'Parana', 'Pernambuco', 'Ceara', 'Maranhao', 'Goias'],
    'Argentina': ['Buenos Aires', 'Cordoba', 'Santa Fe', 'Mendoza', 'Tucuman', 'Entre Rios', 'Salta', 'Chaco', 'Santiago del Estero', 'Misiones'],
    'Chile': ['Santiago', 'Valparaiso', 'Bio Bio', 'La Araucania', 'Los Lagos', 'Coquimbo', 'Atacama', 'Antofagasta', 'Tarapaca', 'Aysen'],
    'Peru': ['Lima', 'Arequipa', 'La Libertad', 'Piura', 'Lambayeque', 'Ancash', 'Junin', 'Cusco', 'Puno', 'Ica'],
    'Colombia': ['Antioquia', 'Cundinamarca', 'Valle del Cauca', 'Atlantico', 'Santander', 'Bolivar', 'Boyaca', 'Cesar', 'Cordoba', 'Magdalena'],
    'Venezuela': ['Zulia', 'Miranda', 'Carabobo', 'Aragua', 'Lara', 'Bolivar', 'Anzoategui', 'Tachira', 'Monagas', 'Sucre'],
    'United Kingdom': ['England', 'Scotland', 'Wales', 'Northern Ireland', 'London', 'Manchester', 'Birmingham', 'Liverpool', 'Leeds', 'Sheffield'],
    'France': ['Ile-de-France', 'Provence', 'Normandy', 'Brittany', 'Burgundy', 'Aquitaine', 'Languedoc', 'Alsace', 'Lorraine', 'Champagne'],
    'Germany': ['Bavaria', 'Saxony', 'Berlin', 'Hamburg', 'Hesse', 'North Rhine-Westphalia', 'Lower Saxony', 'Baden-Wurttemberg', 'Rhineland-Palatinate', 'Thuringia'],
    'Spain': ['Madrid', 'Catalonia', 'Andalusia', 'Valencia', 'Castile and Leon', 'Castile-La Mancha', 'Galicia', 'Basque Country', 'Aragon', 'Murcia'],
    'Italy': ['Lombardy', 'Lazio', 'Campania', 'Sicily', 'Piedmont', 'Veneto', 'Tuscany', 'Puglia', 'Emilia-Romagna', 'Liguria'],
    'Netherlands': ['North Holland', 'South Holland', 'North Brabant', 'Gelderland', 'Utrecht', 'Friesland', 'Overijssel', 'Limburg', 'Drenthe', 'Flevoland'],
    'Belgium': ['Flanders', 'Wallonia', 'Brussels', 'Antwerp', 'East Flanders', 'West Flanders', 'Hainaut', 'Liege', 'Luxembourg', 'Namur'],
    'Switzerland': ['Zurich', 'Bern', 'Vaud', 'Aargau', 'St. Gallen', 'Geneva', 'Lucerne', 'Ticino', 'Valais', 'Basel-Landschaft'],
    'Austria': ['Vienna', 'Upper Austria', 'Lower Austria', 'Styria', 'Tyrol', 'Carinthia', 'Salzburg', 'Vorarlberg', 'Burgenland'],
    'Poland': ['Masovia', 'Silesia', 'Greater Poland', 'Lesser Poland', 'Lodz', 'Pomerania', 'Warmia-Masuria', 'Kuyavia-Pomerania', 'Lubusz', 'Podlaskie'],
    'Czech Republic': ['Prague', 'South Moravia', 'Moravia-Silesia', 'Central Bohemia', 'Plzen', 'Liberec', 'Olomouc', 'Usti nad Labem', 'Hradec Kralove', 'Pardubice'],
    'Russia': ['Moscow', 'Siberia', 'Saint Petersburg', 'Novosibirsk', 'Yekaterinburg', 'Kazan', 'Nizhny Novgorod', 'Chelyabinsk', 'Samara', 'Rostov'],
    'China': ['Beijing', 'Shanghai', 'Guangdong', 'Jiangsu', 'Shandong', 'Henan', 'Sichuan', 'Hunan', 'Hebei', 'Anhui'],
    'Japan': ['Tokyo', 'Osaka', 'Hokkaido', 'Kyoto', 'Hyogo', 'Aichi', 'Fukuoka', 'Kanagawa', 'Chiba', 'Saitama'],
    'India': ['Maharashtra', 'Uttar Pradesh', 'Tamil Nadu', 'Karnataka', 'Gujarat', 'Andhra Pradesh', 'West Bengal', 'Rajasthan', 'Madhya Pradesh', 'Bihar'],
    'Australia': ['New South Wales', 'Victoria', 'Queensland', 'Western Australia', 'South Australia', 'Tasmania', 'Northern Territory', 'Australian Capital Territory'],
    'New Zealand': ['Auckland', 'Wellington', 'Canterbury', 'Waikato', 'Bay of Plenty', 'Manawatu-Wanganui', 'Otago', 'Hawke\'s Bay', 'Taranaki', 'Northland'],
    'South Korea': ['Seoul', 'Busan', 'Incheon', 'Daegu', 'Daejeon', 'Gwangju', 'Ulsan', 'Gyeonggi', 'Gangwon', 'Chungcheong'],
    'Thailand': ['Bangkok', 'Chiang Mai', 'Nakhon Ratchasima', 'Khon Kaen', 'Udon Thani', 'Chonburi', 'Songkhla', 'Surat Thani', 'Nakhon Si Thammarat', 'Phuket'],
    'Vietnam': ['Ho Chi Minh City', 'Hanoi', 'Da Nang', 'Hai Phong', 'Can Tho', 'Binh Duong', 'Dong Nai', 'Khanh Hoa', 'Lam Dong', 'Thua Thien-Hue'],
    'Malaysia': ['Selangor', 'Johor', 'Sabah', 'Sarawak', 'Perak', 'Kedah', 'Kelantan', 'Terengganu', 'Pahang', 'Negeri Sembilan'],
    'Indonesia': ['Java', 'Sumatra', 'Bali', 'Sulawesi', 'Kalimantan', 'Maluku', 'Papua', 'Nusa Tenggara', 'Aceh', 'West Java'],
    'Philippines': ['Metro Manila', 'Cebu', 'Davao', 'Calabarzon', 'Central Luzon', 'Western Visayas', 'Central Visayas', 'Northern Mindanao', 'Zamboanga Peninsula', 'Bicol'],
    'South Africa': ['Gauteng', 'Western Cape', 'KwaZulu-Natal', 'Eastern Cape', 'Free State', 'Mpumalanga', 'Limpopo', 'North West', 'Northern Cape'],
    'Egypt': ['Cairo', 'Alexandria', 'Giza', 'Sharkia', 'Dakahlia', 'Beheira', 'Assiut', 'Sohag', 'Qena', 'Aswan'],
    'Nigeria': ['Lagos', 'Kano', 'Kaduna', 'Katsina', 'Oyo', 'Rivers', 'Bauchi', 'Jigawa', 'Borno', 'Zamfara'],
    'Kenya': ['Nairobi', 'Mombasa', 'Kisumu', 'Nakuru', 'Eldoret', 'Thika', 'Malindi', 'Kakamega', 'Kisii', 'Kericho'],
    'Morocco': ['Casablanca', 'Rabat', 'Fez', 'Marrakech', 'Agadir', 'Tangier', 'Meknes', 'Oujda', 'Kenitra', 'Tetouan'],
    'Algeria': ['Algiers', 'Oran', 'Constantine', 'Annaba', 'Batna', 'Setif', 'Blida', 'Tlemcen', 'Tebessa', 'Bechar'],
    'Tunisia': ['Tunis', 'Sfax', 'Sousse', 'Kairouan', 'Gabes', 'Monastir', 'Gafsa', 'Tozeur', 'Bizerte', 'Hammamet'],
    'Ethiopia': ['Addis Ababa', 'Oromia', 'Amhara', 'Tigray', 'Southern Nations', 'Somali', 'Afar', 'Benishangul-Gumuz', 'Gambella', 'Harari'],
    'Ghana': ['Greater Accra', 'Ashanti', 'Western', 'Eastern', 'Central', 'Volta', 'Northern', 'Upper East', 'Upper West', 'Bono'],
    'Turkey': ['Istanbul', 'Ankara', 'Izmir', 'Bursa', 'Antalya', 'Adana', 'Konya', 'Gaziantep', 'Kayseri', 'Mersin'],
    'Iran': ['Tehran', 'Isfahan', 'Fars', 'Khorasan', 'East Azerbaijan', 'Kerman', 'Sistan and Baluchestan', 'Hormozgan', 'Kermanshah', 'Yazd'],
    'Iraq': ['Baghdad', 'Basra', 'Nineveh', 'Salah ad Din', 'Dhi Qar', 'Wasit', 'Karbala', 'Najaf', 'Babil', 'Diyala'],
    'Saudi Arabia': ['Riyadh', 'Makkah', 'Eastern Province', 'Asir', 'Qassim', 'Hail', 'Tabuk', 'Northern Borders', 'Jazan', 'Najran'],
    'Pakistan': ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad', 'Gilgit-Baltistan', 'Azad Kashmir', 'Federally Administered Tribal Areas'],
    'Bangladesh': ['Dhaka', 'Chittagong', 'Rajshahi', 'Khulna', 'Barisal', 'Sylhet', 'Rangpur', 'Mymensingh'],
    'Myanmar': ['Yangon', 'Mandalay', 'Sagaing', 'Magway', 'Bago', 'Ayeyarwady', 'Tanintharyi', 'Mon', 'Rakhine', 'Kachin'],
    'Sri Lanka': ['Western', 'Central', 'Southern', 'Northern', 'Eastern', 'North Western', 'North Central', 'Uva', 'Sabaragamuwa']
  };
  
  for (const [country, provinces] of Object.entries(countryProvinces)) {
    for (const province of provinces) {
      await Territory.findOrCreate({
        where: { name: `${country} - ${province}` },
        defaults: {
          countryName: country,
          type: 'urban',
          status: 'neutral',
          resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
          production: { credits: 18, lumber: 2, supplies: 2, food: 5, technology: 2 },
          population: { total: 500, growth: 0.01, happiness: 20, loyalty: 15 },
          government: { type: 'anarchy', president: null, ministers: [], council: [], laws: [], taxRate: 0.05 },
          military: { defense: 2, troops: 0, maxTroops: 20, fortifications: 0, weapons: 0 },
          economy: { gdp: 100, tradeRoutes: [], companies: [] },
          environment: { pollution: 0, radiation: 0, weather: 'clear' },
          connections: [],
          events: [],
          stats: { battlesWon: 0, battlesLost: 0, totalTrade: 0, electionsHeld: 0, disasters: 0 },
          lastUpdate: new Date(),
          ownerId: null
        }
      });
    }
  }
};

// Associations
Territory.associate = (models) => {
  Territory.belongsTo(models.User, { as: 'owner', foreignKey: 'ownerId' });
  Territory.belongsTo(models.Alliance, { as: 'mandateAlliance', foreignKey: 'mandateAllianceId' });
  Territory.belongsTo(models.Alliance, { as: 'allianceOwner', foreignKey: 'allianceOwnerId' });
  Territory.hasMany(models.User, { as: 'residents', foreignKey: 'currentTerritoryId' });
  if (models.ProvinceBattle) {
    Territory.hasMany(models.ProvinceBattle, { as: 'provinceBattles', foreignKey: 'territoryId' });
  }
};

module.exports = Territory; 