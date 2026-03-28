require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Household = require('./models/Household');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/smart_energy_topic';

async function seed() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB for seeding');

  const householdId = 'home-1';
  const ownerName = 'Alice';
  const password = process.env.SAMPLE_ADMIN_PASSWORD || 'admin123';
  const passwordHash = bcrypt.hashSync(password, 8);
  const sampleIntervalMinutes = Number(process.env.SAMPLE_INTERVAL_MINUTES) || 60;

  let hh = await Household.findOne({ householdId });
  if (!hh) {
    hh = new Household({ householdId, ownerName, passwordHash, devices: [] });
  } else {
    hh.passwordHash = passwordHash;
    hh.ownerName = ownerName;
    hh.devices = hh.devices || [];
  }

  const now = new Date();
  const hoursBack = 48;
  const stepMinutes = sampleIntervalMinutes;
  const totalPoints = Math.floor((hoursBack * 60) / stepMinutes);

  function genReadings(avgWatt, variance = 0.12) {
    const readings = [];
    for (let i = totalPoints - 1; i >= 0; i--) {
      const ts = new Date(now.getTime() - i * stepMinutes * 60 * 1000);
      const jitter = (Math.random() * 2 - 1) * (avgWatt * variance);
      const watt = Math.max(1, Math.round(avgWatt + jitter));
      readings.push({ timestamp: ts, watt });
    }
    return readings;
  }

  const devicesData = [
    { deviceId: 'fridge-1', name: 'Refrigerator', category: 'kitchen', avgWatt: 120 },
    { deviceId: 'ac-1', name: 'Air Conditioner', category: 'climate', avgWatt: 1500 },
    { deviceId: 'tv-1', name: 'Television', category: 'entertainment', avgWatt: 85 },
    { deviceId: 'wm-1', name: 'Washing Machine', category: 'laundry', avgWatt: 500 },
    { deviceId: 'micro-1', name: 'Microwave Oven', category: 'kitchen', avgWatt: 900 },
    { deviceId: 'fan-1', name: 'Ceiling Fan', category: 'climate', avgWatt: 70 },
    { deviceId: 'pc-1', name: 'Desktop Computer', category: 'workstation', avgWatt: 250 },
    { deviceId: 'router-1', name: 'Wi-Fi Router', category: 'network', avgWatt: 15 }
  ];

  hh.devices = devicesData.map(d => ({
    deviceId: d.deviceId,
    name: d.name,
    category: d.category,
    readings: genReadings(d.avgWatt, 0.15)
  }));

  await hh.save();
  console.log('Seeded household:', householdId);
  await mongoose.disconnect();
  console.log('Disconnected. Seeding complete.');
}

seed().catch(err => {
  console.error('Seeding error', err);
  process.exit(1);
});
