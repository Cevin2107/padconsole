import { describe, expect, test } from "vitest";
import {
  advanceBird,
  birdAction,
  birdLeaders,
  birdRanges,
  createBirdRound,
  finishBirdMatch,
} from "../games/bird-count";

const seats = (size: number) =>
  Array.from({ length: size }, (_, id) => ({ id, count: 0, points: 0 }));
describe("Bird Count", () => {
  test.each([1, 10, 11])(
    "all wrong still closes round %i after the last submission",
    (round) => {
      const match = createBirdRound(
        "wrong",
        round,
        seats(2),
        [0, 1],
        () => 0.51,
      );
      advanceBird(match, 3);
      expect(birdAction(match, 0, 1, true)).toBe(true);
      expect(match.view.stage).toBe("count");
      expect(birdAction(match, 1, 2, true)).toBe(true);
      expect(match.view.stage).toBe("reveal");
      expect(match.view.winner).toBeUndefined();
      expect(match.view.ranks).toEqual([0, 1]);
      expect(finishBirdMatch(match.view)).toBe(round >= 10);
    },
  );
  test("a scoring tie allows exactly one extra round even if it has no correct answers", () => {
    const entries = seats(2).map((e) => ({ ...e, points: 1 }));
    const match = createBirdRound("tied", 10, entries, [0, 1], () => 0.51);
    expect(finishBirdMatch(match.view)).toBe(false);
    match.view.round++;
    advanceBird(match, 3);
    birdAction(match, 0, 0, true);
    birdAction(match, 1, 0, true);
    expect(finishBirdMatch(match.view)).toBe(true);
  });
  test("bots count and submit through the same round logic", () => {
    const match = createBirdRound(
      "bots",
      1,
      seats(2),
      [0, 1],
      () => 0.5,
      [0, 1],
    );
    advanceBird(match, 3);
    advanceBird(match, 4);
    expect(
      match.view.entries.every((e) => e.count > 0 && e.at === undefined),
    ).toBe(true);
    advanceBird(match, 6);
    expect(match.view.entries.filter((e) => e.points === 1)).toHaveLength(2);
  });
  test.each([2, 4, 6, 8])(
    "%i seats can submit until everyone is done",
    (size) => {
      const ids = seats(size);
      const match = createBirdRound(
        "test",
        1,
        ids,
        ids.map((e) => e.id),
        () => 0.51,
      );
      const total = match.flock.birds.length;
      expect(birdAction(match, 0, 1, false)).toBe(false);
      advanceBird(match, 3);
      advanceBird(match, 0.3);
      expect(birdAction(match, 0, 1, false)).toBe(true);
      expect(birdAction(match, 0, 1, false)).toBe(false);
      expect(birdAction(match, 0, 1, true)).toBe(true);
      expect(birdAction(match, 0, total, true)).toBe(false);
      expect(birdAction(match, 1, total, true)).toBe(true);
      if (size > 2) {
        expect(match.view.stage).toBe("count");
        expect(match.view.entries[1].correct).toBeUndefined();
        advanceBird(match, 0.5);
        for (let id = 2; id < size; id++)
          expect(birdAction(match, id, total, true)).toBe(true);
      }
      expect(birdAction(match, size - 1, total, true)).toBe(false);
      expect(match.view.ranks).toHaveLength(size);
      expect(match.view.ranks[0]).toBe(1);
      expect(match.view.entries.filter((e) => e.correct)).toHaveLength(
        size - 1,
      );
      expect(match.view.answer).toBe(total);
      expect(birdLeaders(match.view.entries)).toEqual([1]);
    },
  );
  test("overall rankings prioritize correct rounds, then summed time", () => {
    const results = [
      { id: 0, count: 0, points: 3, correctTicks: 600 },
      { id: 1, count: 0, points: 3, correctTicks: 650 },
      { id: 2, count: 0, points: 2, correctTicks: 200 },
    ];
    expect(birdLeaders(results)).toEqual([0]);
    results[1].correctTicks = 600;
    expect(birdLeaders(results)).toEqual([0, 1]);
  });
  test("each tier can generate both endpoints, without revealing the flock on the phone", () => {
    for (let round = 1; round <= 10; round++) {
      const [min, max] = birdRanges[Math.floor((round - 1) / 2)];
      for (const [roll, total] of [
        [0, min],
        [0.999, max],
      ]) {
        let seed = 33;
        const random = () =>
          (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        let first = true;
        const match = createBirdRound("test", round, seats(2), [0, 1], () => {
          if (!first) return random();
          first = false;
          return roll;
        });
        expect(match.flock.birds).toHaveLength(total);
        for (const [i, bird] of match.flock.birds.entries()) {
          for (const other of match.flock.birds.slice(i + 1)) {
            expect(
              Math.hypot(bird.x - other.x, bird.z - other.z),
            ).toBeGreaterThan(1.35);
          }
        }
        expect(match.view.answer).toBeUndefined();
        expect(match.view).not.toHaveProperty("flock");
        expect(match.flock.props.length).toBe(
          round >= 5 ? (Math.floor((round - 1) / 2) - 1) * 6 : 0,
        );
        expect(
          new Set(match.flock.birds.map((b) => b.x + "," + b.z)).size,
        ).toBe(total);
      }
    }
  });
  test("a tie-break waits for every eligible player past the old deadline", () => {
    const match = createBirdRound("test", 11, seats(4), [0, 3], Math.random);
    advanceBird(match, 3);
    expect(birdAction(match, 1, match.flock.birds.length, true)).toBe(false);
    const answer = match.flock.birds.length;
    expect(birdAction(match, 0, answer, true)).toBe(true);
    advanceBird(match, 45);
    expect(match.view.stage).toBe("count");
    expect(birdAction(match, 3, answer, true)).toBe(true);
    expect(match.view.stage).toBe("reveal");
    expect(match.view.ranks).toEqual([0, 3]);
    expect(match.view.winner).toBe(0);
  });
});
