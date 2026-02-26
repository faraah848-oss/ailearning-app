import mongoose from 'mongoose';

const connectDB = async () => {
  if (!process.env.MONGODB_URI) {
    console.error('❌ MONGODB_URI is missing from environment variables');
    return;
  }
  const MAX_RETRIES = 5;
  let retryDelay = 2000; // Start with 2 seconds

  for (let i = 0; i < MAX_RETRIES; i++) {
    try {
      const timestamp = new Date().toLocaleString();
      console.log(`[${timestamp}] 🔌 Attempting MongoDB connection (Attempt ${i + 1}/${MAX_RETRIES})...`);

      await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 10000,
        family: 4,
        tlsAllowInvalidCertificates: true // Workaround for system-level SSL/TLS Alert 80 issues
      });

      console.log(`[${new Date().toLocaleString()}] ✅ MongoDB connected successfully`);
      return;
    } catch (err) {
      const timestamp = new Date().toLocaleString();
      console.error(`[${timestamp}] ❌ MongoDB connection error:`, err.message);

      // Specific diagnostic for IP whitelisting
      if (err.name === 'MongooseServerSelectionError' || err.message.includes('Could not connect to any servers')) {
        console.warn('💡 DIAGNOSTIC: This often indicates your current IP is not whitelisted in MongoDB Atlas.');
        console.warn('👉 Please check: https://www.mongodb.com/docs/atlas/security-whitelist/');
      }

      if (i < MAX_RETRIES - 1) {
        console.log(`⚠️ Retrying in ${retryDelay / 1000} seconds...`);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
        retryDelay *= 2; // Exponential backoff
      } else {
        console.error('🔥 FINAL ERROR: Please verify your MONGODB_URI, network access, and IP whitelist.');
        process.exit(1);
      }
    }
  }
};

mongoose.connection.on('disconnected', () => {
  console.log(`[${new Date().toLocaleString()}] ⚠️ MongoDB disconnected. Attempting to reconnect...`);
  connectDB();
});

mongoose.connection.on('error', (err) => {
  console.error(`[${new Date().toLocaleString()}] ❌ MongoDB runtime error:`, err);
});

export default connectDB;
