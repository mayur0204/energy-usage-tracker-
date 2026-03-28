require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const deviceRoutes = require('./routes/deviceData');
const logger = require('./middleware/logger');

const app = express();
app.use(bodyParser.json());
app.use(cors());
app.use(logger);

app.use('/api/auth', authRoutes);
app.use('/api/devices', deviceRoutes);

app.get('/', (req, res) => res.send('Smart Energy Topic Backend'));

const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/smart_energy_topic';

mongoose.connect(MONGO_URI, {
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 10000
})
  .then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => console.log('Server started on port', PORT));
  })
  .catch(err => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });
