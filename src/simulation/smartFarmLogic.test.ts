import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_STATE,
  computeLedState,
  evaluateActuators,
  moistureToAnalog,
  refillTank,
  setManualMoisture,
  setManualPump,
  stepSmartFarm,
  togglePumpMode,
} from './smartFarmLogic';

test('moistureToAnalog maps 0% to 1023 and 100% to 220 inversely', () => {
  assert.equal(moistureToAnalog(0), 1023);
  assert.equal(moistureToAnalog(100), 220);
  assert.equal(moistureToAnalog(-20), 1023);
  assert.equal(moistureToAnalog(140), 220);
});

test('computeLedState follows exact mBlock rules: >1000 red, >500 yellow, <=500 green', () => {
  // AO > 1000 -> red (건조)
  assert.equal(moistureToAnalog(0), 1023);
  assert.equal(computeLedState(0), 'red');
  assert.equal(moistureToAnalog(2), 1007);
  assert.equal(computeLedState(2), 'red');

  // AO 501..1000 -> yellow (적정)
  assert.equal(moistureToAnalog(3), 999);
  assert.equal(computeLedState(3), 'yellow');
  assert.equal(moistureToAnalog(35), 742);
  assert.equal(computeLedState(35), 'yellow');
  assert.equal(moistureToAnalog(65), 501);
  assert.equal(computeLedState(65), 'yellow');

  // AO <= 500 -> green (충분)
  assert.equal(moistureToAnalog(66), 493);
  assert.equal(computeLedState(66), 'green');
  assert.equal(moistureToAnalog(82), 365);
  assert.equal(computeLedState(82), 'green');
});

test('motor runs 2s WITHOUT re-reading sensor, then stops and waits 2s before next read', () => {
  let state = { ...setManualMoisture(INITIAL_STATE, 1), evaporationRate: 0 }; // AO 1015 -> 건조
  assert.equal(state.programPhase, 'pump_wait');
  assert.equal(state.ledState, 'red');
  assert.equal(state.pumpRunning, true);
  assert.equal(state.lastReadAo, 1015);
  assert.equal(state.pumpTimerSec, 2.0);

  // Even if user changes physical moisture to wet mid-burst, sensor read MUST wait!
  state = setManualMoisture(state, 82); // physical AO = 365, but Arduino waits!
  assert.equal(state.programPhase, 'pump_wait');
  assert.equal(state.pumpRunning, true);
  assert.equal(state.ledState, 'red');
  assert.equal(state.lastReadAo, 1015);

  // Advance 1.0s (5 x 0.2s): still pumping, LED still red, lastReadAo still 1015
  for (let i = 0; i < 5; i++) {
    state = stepSmartFarm(state, 0.2);
  }
  assert.equal(state.programPhase, 'pump_wait');
  assert.equal(state.pumpRunning, true);
  assert.equal(state.ledState, 'red');
  assert.equal(state.lastReadAo, 1015);

  // Advance remaining 1.0s: pump_wait ends -> 모터_정지 -> enters loop_wait (2.0s)
  for (let i = 0; i < 5; i++) {
    state = stepSmartFarm(state, 0.2);
  }
  assert.equal(state.programPhase, 'loop_wait');
  assert.equal(state.pumpRunning, false);
  assert.equal(state.pumpTimerSec, 2.0);
  // Sensor has NOT been read yet during loop_wait
  assert.equal(state.ledState, 'red');

  // Advance 2.0s loop_wait (10 x 0.2s): now Arduino reads wet soil -> green!
  for (let i = 0; i < 10; i++) {
    state = stepSmartFarm(state, 0.2);
  }
  assert.equal(state.programPhase, 'loop_wait');
  assert.equal(state.pumpRunning, false);
  assert.equal(state.ledState, 'green');
  assert.ok(state.lastReadAo <= 500);
});

test('stepSmartFarm raises moisture and depletes tank when pump runs', () => {
  let state = setManualMoisture(INITIAL_STATE, 1);
  const startMoisture = state.moisture;
  const startTank = state.waterLevel;

  for (let i = 0; i < 5; i++) {
    state = stepSmartFarm(state, 0.2);
  }

  assert.ok(state.moisture > startMoisture, 'moisture should rise during watering');
  assert.ok(state.waterLevel < startTank, 'tank level should drop during watering');
  assert.ok(state.totalWateredMl > 0, 'totalWateredMl should accumulate');
});

test('empty water tank disables pump and triggers warning; refill restores water level', () => {
  let state = { ...setManualMoisture(INITIAL_STATE, 1), waterLevel: 0.2 };
  const evaluated = evaluateActuators(state);
  assert.equal(evaluated.pumpRunning, false);
  assert.equal(evaluated.tankEmptyWarning, true);

  state = refillTank(state);
  assert.equal(state.waterLevel, 100);
  assert.equal(state.tankEmptyWarning, false);
});

test('manual pump mode overrides auto logic', () => {
  let state = setManualMoisture(INITIAL_STATE, 82); // AO 365 -> green
  assert.equal(state.ledState, 'green');
  assert.equal(state.pumpRunning, false);

  state = setManualPump(state, true);
  assert.equal(state.pumpMode, 'manual');
  assert.equal(state.pumpRunning, true);

  state = togglePumpMode(state, 'auto');
  assert.equal(state.pumpMode, 'auto');
  assert.equal(state.pumpRunning, false);
});
