const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    // provide a sensible default for development if the env var is missing
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/clarityai';

    if (!process.env.MONGODB_URI) {
      console.warn('⚠️  MONGODB_URI not set; falling back to', mongoUri);
    }

    const conn = await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`❌ MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};

mongoose.connection.on('disconnected', () => {
  console.warn('⚠️  MongoDB disconnected');
});

module.exports = connectDB;
