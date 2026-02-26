import mongoose from 'mongoose';
import 'dotenv/config';

async function diagnose() {
    console.log('--- Database Diagnostic ---');
    console.log('MONGODB_URI:', process.env.MONGODB_URI ? process.env.MONGODB_URI.replace(/:([^:@]+)@/, ':****@') : 'MISSING');

    if (!process.env.MONGODB_URI || process.env.MONGODB_URI.includes('USER:PASSWORD')) {
        console.error('❌ Error: MONGODB_URI still contains placeholders.');
        process.exit(1);
    }

    try {
        console.log('Attempting connection...');
        await mongoose.connect(process.env.MONGODB_URI, {
            serverSelectionTimeoutMS: 5000,
            family: 4,
            tlsAllowInvalidCertificates: true
        });
        console.log('✅ Connection successful!');
        await mongoose.disconnect();
    } catch (err) {
        console.error('❌ Connection failed:', err.message);
        console.error('Stack:', err.stack);
    }
    process.exit(0);
}
diagnose();
