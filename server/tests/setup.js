const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongoServer;

// Configures test environment variables, starts in-memory MongoDB, and connects Mongoose.
const connectTestDB = async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-jwt-secret-for-opsboard';
  process.env.JWT_EXPIRES_IN = '1h';

  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
};

// Deletes all documents from every collection so each test runs against a clean database.
const clearTestDB = async () => {
  const { collections } = mongoose.connection;
  const names = Object.keys(collections);

  for (const name of names) {
    await collections[name].deleteMany({});
  }
};

// Closes the Mongoose connection and stops the in-memory MongoDB server.
const closeTestDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }

  if (mongoServer) {
    await mongoServer.stop();
  }
};

// Registers a user via the API and returns the issued JWT token and user profile.
const registerAndGetToken = async (app, overrides = {}) => {
  const payload = {
    name: 'Alice Dev',
    email: 'alice@example.com',
    password: 'password123',
    ...overrides,
  };

  const res = await request(app).post('/api/auth/register').send(payload);
  return {
    token: res.body.data.token,
    user: res.body.data.user,
  };
};

module.exports = {
  connectTestDB,
  clearTestDB,
  closeTestDB,
  registerAndGetToken,
};
