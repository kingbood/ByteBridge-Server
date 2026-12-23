CREATE TABLE `bb_enrollments` (
  seq INTEGER PRIMARY KEY,
  actor TEXT UNIQUE REFERENCES accounts(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK(kind IN ('participant','admin','technical','bot','test')),
  joinedAt INTEGER NOT NULL,
  closed INTEGER NOT NULL CHECK(closed IN (0,1))
);
--> statement-breakpoint
CREATE TABLE `bb_founders` (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT UNIQUE REFERENCES accounts(id) ON DELETE SET NULL,
  joinedAt INTEGER NOT NULL,
  discount INTEGER NOT NULL CHECK(discount BETWEEN 0 AND 100),
  revokedAt INTEGER
);
--> statement-breakpoint
CREATE TABLE `bb_subscriptions` (
  actor TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK(tier IN ('PRO','BUSINESS')),
  state TEXT NOT NULL CHECK(state IN ('TRIAL','ACTIVE','CANCELLED','SUSPENDED','EXPIRED')),
  startsAt INTEGER NOT NULL,
  endsAt INTEGER,
  suspendedFrom TEXT CHECK(suspendedFrom IN ('TRIAL','ACTIVE','CANCELLED')),
  origin TEXT NOT NULL,
  CHECK(endsAt IS NULL OR endsAt>=startsAt),
  CHECK(state!='TRIAL' OR endsAt IS NOT NULL),
  CHECK((state='SUSPENDED')=(suspendedFrom IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE `bb_trials` (
  actor TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK(tier IN ('PRO','BUSINESS')),
  grantedAt INTEGER NOT NULL,
  endsAt INTEGER NOT NULL CHECK(endsAt>grantedAt),
  origin TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE `bb_discounts` (
  actor TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  discount INTEGER NOT NULL CHECK(discount BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE `bb_devices` (
  actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  id TEXT NOT NULL CHECK(length(id)=32),
  label TEXT NOT NULL,
  activatedAt INTEGER NOT NULL,
  lastSeenAt INTEGER NOT NULL,
  PRIMARY KEY(actor,id)
);
--> statement-breakpoint
CREATE TABLE `bb_usage` (
  actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  benefit TEXT NOT NULL CHECK(benefit IN ('bumps','promotions')),
  request TEXT NOT NULL,
  periodStart INTEGER NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY(actor,benefit,request),
  UNIQUE(actor,benefit,periodStart,request)
);
--> statement-breakpoint
CREATE TABLE `bb_promos` (
  code TEXT PRIMARY KEY NOT NULL,
  tier TEXT NOT NULL CHECK(tier IN ('PRO','BUSINESS')),
  discount INTEGER NOT NULL CHECK(discount BETWEEN 1 AND 100),
  expiresAt INTEGER NOT NULL,
  maxUses INTEGER NOT NULL CHECK(maxUses>0),
  disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1)),
  used INTEGER NOT NULL DEFAULT 0 CHECK(used BETWEEN 0 AND maxUses)
);
--> statement-breakpoint
CREATE TABLE `bb_redemptions` (
  actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  code TEXT NOT NULL REFERENCES bb_promos(code),
  created INTEGER NOT NULL,
  PRIMARY KEY(actor,code)
);
--> statement-breakpoint
CREATE TABLE `bb_membership_history` (
  id INTEGER PRIMARY KEY,
  actor TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  issuer TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  created INTEGER NOT NULL,
  before TEXT,
  after TEXT,
  reason TEXT
);
--> statement-breakpoint
CREATE TABLE `bb_organizations` (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE `bb_org_members` (
  organization TEXT NOT NULL REFERENCES bb_organizations(id),
  actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('owner','manager','member')),
  joinedAt INTEGER NOT NULL,
  PRIMARY KEY(organization,actor)
);
--> statement-breakpoint
CREATE TABLE `bb_orders` (
  id TEXT PRIMARY KEY NOT NULL,
  actor TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK(kind IN ('subscription','renewal','change','bump','promotion')),
  tier TEXT CHECK(tier IN ('PRO','BUSINESS')),
  period TEXT CHECK(period IN ('month','year')),
  amount INTEGER NOT NULL CHECK(amount>=0),
  state TEXT NOT NULL CHECK(state IN ('pending','settled','cancelled','refunded')),
  currency TEXT NOT NULL DEFAULT 'RUB' CHECK(currency='RUB'),
  test INTEGER NOT NULL DEFAULT 1 CHECK(test IN (0,1)),
  created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE `bb_payment_events` (
  provider TEXT NOT NULL,
  eventId TEXT NOT NULL,
  orderId TEXT NOT NULL REFERENCES bb_orders(id),
  kind TEXT NOT NULL CHECK(kind IN ('settled','cancelled','refunded')),
  amount INTEGER NOT NULL CHECK(amount>=0),
  created INTEGER NOT NULL,
  PRIMARY KEY(provider,eventId),
  UNIQUE(orderId,kind)
);
