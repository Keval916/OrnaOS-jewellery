import test from 'node:test';
import assert from 'node:assert/strict';
import {canManageSharedMovement,canManageTransfers,allowedTransferTransition,section7ExpectedStatus,draftEInvoiceStatus,canPopulateDemo,idempotencyPayloadMatches} from '../src/lib/mission-safety.ts';
import { toFineWeight, calculateJewelleryPrice } from '../src/lib/decimal.ts';
test('shared movement fails closed for staff and incomplete module rights', () => {
  assert.equal(canManageSharedMovement('STAFF',true,true,true,true),false);
  assert.equal(canManageSharedMovement('MANAGER',true,true,true,false),false);
  assert.equal(canManageSharedMovement('OWNER',true,false,true,false),true);
  assert.equal(canManageSharedMovement('OWNER',false,false,false,false),false);
});
test('transfers require management and permitted module; cannot receive twice or cancel', () => {
  assert.equal(canManageTransfers('MANAGER',false),false);
  assert.equal(canManageTransfers('STAFF',true),false);
  assert.equal(canManageTransfers('OWNER',true),true);
  assert.equal(allowedTransferTransition('DISPATCHED','RECEIVED'),true);
  assert.equal(allowedTransferTransition('RECEIVED','RECEIVED'),false);
  assert.equal(allowedTransferTransition('DISPATCHED','CANCELLED'),false);
});
test('Section 7 transition preconditions', () => {
  assert.equal(section7ExpectedStatus('APPROVED'),'DRAFT');
  assert.equal(section7ExpectedStatus('REJECTED'),'DRAFT');
  assert.equal(section7ExpectedStatus('REVERSED'),'APPROVED');
  assert.equal(section7ExpectedStatus('DRAFT'),null);
});
test('manual e-invoice references are never verified', () => {
  assert.equal(draftEInvoiceStatus('manual-irn'),'UNVERIFIED_EXTERNAL');
  assert.equal(draftEInvoiceStatus(null,'ack'),'UNVERIFIED_EXTERNAL');
  assert.equal(draftEInvoiceStatus(null,null,'eway'),'UNVERIFIED_EXTERNAL');
  assert.equal(draftEInvoiceStatus('  '),'JSON_EXPORTED');
});
test('demo seed needs explicit local development switch', () => {
  assert.equal(canPopulateDemo('production','1'),false);
  assert.equal(canPopulateDemo('development',undefined),false);
  assert.equal(canPopulateDemo('development','1'),true);
});
test('ledger duplicate payloads must match tenant and values', () => {
  assert.equal(idempotencyPayloadMatches(['A','10.0000'],['A','10.0000']),true);
  assert.equal(idempotencyPayloadMatches(['A','10.0000'],['B','10.0000']),false);
  assert.equal(idempotencyPayloadMatches(['A','10.0000'],['A','11.0000']),false);
});
test('fine gold and amount arithmetic uses explicit decimal precision', () => {
  assert.equal(toFineWeight('10.0000','91.6').toFixed(4),'9.1600');
  assert.equal(toFineWeight('0.0005','91.6').toFixed(4),'0.0005');
  assert.equal(calculateJewelleryPrice({netWeightG:'10',ratePerGram:'7000',makingChargeType:'FIXED',makingChargeVal:'1000',gstPct:'3'}).totalAmount,'73130.00');
});

import { validateAndComputeWeight } from '../src/lib/smartweigh/weight-engine.ts';
test('SmartWeigh validates physical weight and exact fine metal', () => {
  const actual = validateAndComputeWeight({ grossWeight: '10.1000', tareWeight: '0.1000', stoneWeight: '0.5000', purityPct: 91.6 });
  assert.equal(actual.valid,true);
  assert.equal(actual.netWeightG,'9.5000');
  assert.equal(actual.fineGoldEqG,'8.7020');
  for (const input of [{grossWeight:'NaN'},{grossWeight:'Infinity'},{grossWeight:0},{grossWeight:2,stoneWeight:3},{grossWeight:2,isStable:false},{grossWeight:2,isOverload:true},{grossWeight:2,measuredAtIso:'invalid'},{grossWeight:2,purityPct:101}]) {
    assert.equal(validateAndComputeWeight(input).valid,false);
  }
});
