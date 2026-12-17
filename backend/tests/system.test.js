import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-that-is-long-enough';
process.env.ADMIN_BOOTSTRAP_KEY = 'test-only-admin-bootstrap-key-32-bytes';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';

const { default: app } = await import('../src/app.js');
const testDatabaseUri = process.env.MONGODB_TEST_URI;
let adminToken;
let adminUserId;
let customerToken;
let vendorToken;
let dishId;
let sectionId;
let vendorUserId;
let customerUserId;

before(async () => {
  if (!testDatabaseUri) return;
  const databaseName = new URL(testDatabaseUri).pathname.slice(1).split('/')[0];
  if (!/(^|[-_])test($|[-_])/i.test(databaseName)) {
    throw new Error('MONGODB_TEST_URI must target a database with "test" in its name.');
  }
  await mongoose.connect(testDatabaseUri);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
});

after(async () => {
  if (!testDatabaseUri) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('requires a bootstrap key for the first admin and approves later accounts', { skip: !testDatabaseUri }, async () => {
  const status = await request(app).get('/api/auth/registration-status').expect(200);
  assert.deepEqual(status.body, { hasUsers: false, bootstrapAvailable: true, registrationEnabled: true });

  const firstProfile = {
    name: 'First Administrator',
    email: 'admin@example.test',
    password: 'a-secure-test-password',
    role: 'customer',
    accountType: 'staff',
    staffRole: 'Canteen Manager'
  };
  await request(app).post('/api/auth/register').send(firstProfile).expect(403);

  const admin = await request(app)
    .post('/api/auth/register')
    .send({ ...firstProfile, bootstrapKey: process.env.ADMIN_BOOTSTRAP_KEY })
    .expect(200);
  assert.equal(admin.body.user.role, 'admin');
  assert.equal(admin.body.user.approvalStatus, 'approved');
  adminToken = admin.body.token;
  adminUserId = admin.body.user.id;

  const vendor = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Campus Vendor',
      email: 'vendor@example.test',
      password: 'another-secure-test-password',
      role: 'vendor',
      accountType: 'student',
      idNumber: 'STU-001',
      course: 'Food Services',
      stallName: 'Test Kitchen'
    })
    .expect(202);
  assert.equal(vendor.body.pending, true);

  await request(app)
    .post('/api/auth/login')
    .send({ email: 'vendor@example.test', password: 'another-secure-test-password' })
    .expect(403);

  const accounts = await request(app)
    .get('/api/auth/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const vendorAccount = accounts.body.users.find((account) => account.email === 'vendor@example.test');
  vendorUserId = vendorAccount.id;
  assert.equal(vendorAccount.idNumber, 'STU-001');

  await request(app)
    .patch(`/api/auth/users/${vendorUserId}/approval`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ approvalStatus: 'approved' })
    .expect(200);

  const vendorLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'vendor@example.test', password: 'another-secure-test-password' })
    .expect(200);
  vendorToken = vendorLogin.body.token;
  assert.equal(vendorLogin.body.user.stall.approved, true);
});

test('keeps orders within a vendor, validates delivery sections, and protects admin access', { skip: !testDatabaseUri }, async () => {
  const section = await request(app)
    .post('/api/stalls/sections')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ building: 'North Hall', room: '204' })
    .expect(201);
  sectionId = section.body.section._id;

  await request(app)
    .patch('/api/stalls/mine')
    .set('Authorization', `Bearer ${vendorToken}`)
    .send({ name: 'Test Kitchen', building: 'Canteen Block', room: '7' })
    .expect(200);

  const menuItem = await request(app)
    .post('/api/dishes')
    .set('Authorization', `Bearer ${vendorToken}`)
    .send({ name: 'Test Meal', description: 'A test dish', price: 42 })
    .expect(201);
  dishId = menuItem.body.dish._id;

  const customer = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Campus Customer',
      email: 'customer@example.test',
      password: 'customer-test-password-123',
      role: 'customer',
      accountType: 'student',
      idNumber: 'STU-002',
      course: 'Computer Science'
    })
    .expect(202);
  assert.equal(customer.body.pending, true);

  const accountList = await request(app)
    .get('/api/auth/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  customerUserId = accountList.body.users.find((account) => account.email === 'customer@example.test').id;
  await request(app)
    .patch(`/api/auth/users/${customerUserId}/approval`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ approvalStatus: 'approved' })
    .expect(200);

  const customerLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'customer@example.test', password: 'customer-test-password-123' })
    .expect(200);
  customerToken = customerLogin.body.token;

  await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      items: [{ dishId, quantity: 2 }],
      fulfillment: 'delivery',
      paymentMethod: 'Cash on Handover'
    })
    .expect(400);

  const placedOrder = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      items: [{ dishId, quantity: 2 }],
      fulfillment: 'delivery',
      sectionId,
      paymentMethod: 'Cash on Handover'
    })
    .expect(201);
  assert.equal(placedOrder.body.order.total, 94);
  assert.equal(placedOrder.body.order.location, 'North Hall, Room 204');

  await request(app)
    .patch(`/api/auth/users/${vendorUserId}/role`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ role: 'admin' })
    .expect(200);
});

test('rejects unauthenticated access and blocks administrator lockout', { skip: !testDatabaseUri }, async () => {
  await request(app).get('/api/auth/users').expect(401);
  await request(app)
    .patch(`/api/auth/users/${adminUserId}/role`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ role: 'customer' })
    .expect(400);
});
