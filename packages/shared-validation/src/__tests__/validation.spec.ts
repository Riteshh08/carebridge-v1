import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CarePackType, MobilityLevel, UserRole, VisitSlotWindow } from '@carebridge/shared-types';
import {
  createBookingSchema,
  createFamilyMemberSchema,
  registerSchema,
  vitalsReadingInputSchema,
} from '../index.js';

describe('shared-validation schemas', () => {
  it('normalizes 10-digit Indian phone numbers to +91 format on register', () => {
    const parsed = registerSchema.parse({
      fullName: 'Aarav Kulkarni',
      email: 'Aarav@Example.com',
      phone: '9876543210',
      password: 'CareBridge123',
      role: UserRole.CUSTOMER,
    });

    assert.equal(parsed.phone, '+919876543210');
    assert.equal(parsed.email, 'aarav@example.com');
    assert.equal(parsed.city, 'Pune');
  });

  it('rejects cities outside Pune in V1 family member schema', () => {
    const result = createFamilyMemberSchema.safeParse({
      fullName: 'Meera Deshmukh',
      age: 74,
      gender: 'FEMALE',
      relationshipToCustomer: 'Mother',
      mobilityLevel: MobilityLevel.ASSISTED,
      addressLine1: 'Flat 402, Gulmohar Residency, Kothrud',
      locality: 'Kothrud',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '411038',
      latitude: 18.5074,
      longitude: 73.8077,
      localEmergencyContact: {
        fullName: 'Suresh Joshi',
        relationship: 'Neighbor',
        phone: '9822012345',
      },
    });

    assert.equal(result.success, false);
  });

  it('enforces exact visit count and distinct dates for MONTHLY_3_VISITS pack', () => {
    const valid = createBookingSchema.safeParse({
      familyMemberId: 'fam_12345678',
      packType: CarePackType.MONTHLY_3_VISITS,
      packCycleMonth: '2026-12',
      visits: [
        { scheduledDate: '2026-12-05', slotWindow: VisitSlotWindow.MORNING_8_11 },
        { scheduledDate: '2026-12-15', slotWindow: VisitSlotWindow.MORNING_8_11 },
        { scheduledDate: '2026-12-26', slotWindow: VisitSlotWindow.AFTERNOON_14_17 },
      ],
    });
    assert.equal(valid.success, true);

    const wrongCount = createBookingSchema.safeParse({
      familyMemberId: 'fam_12345678',
      packType: CarePackType.MONTHLY_3_VISITS,
      packCycleMonth: '2026-12',
      visits: [{ scheduledDate: '2026-12-05', slotWindow: VisitSlotWindow.MORNING_8_11 }],
    });
    assert.equal(wrongCount.success, false);
  });

  it('rejects physiologically invalid BP where systolic <= diastolic', () => {
    const result = vitalsReadingInputSchema.safeParse({
      systolicBp: 80,
      diastolicBp: 110,
    });
    assert.equal(result.success, false);
  });
});
