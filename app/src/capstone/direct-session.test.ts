import { expect, test } from "bun:test";
import { fixtureSession } from "../session/fixtures.ts";
import { projectSession, projectTime } from "./direct-session.ts";

test("the project never borrows a different session", () => {
  const project = fixtureSession({ kind: "capstone", mapItemId: "C2.S2" });
  expect(projectSession("C2", project)).toEqual(project);
  expect(projectSession("C1", project)).toBeNull();
  expect(projectSession("C2", fixtureSession())).toBeNull();
  expect(projectSession("C2", { ...project, endedAt: project.startedAt })).toBeNull();
});

test("draft time continues after reload, ignores long pauses and hidden tabs, and retries on a lost beat", async () => {
  let now = 0;
  let offline = true;
  const times: number[] = [];
  const time = projectTime(
    1.5,
    () => now,
    async (ms) => {
      if (offline) throw Error("offline");
      times.push(ms);
    },
  );
  now = 5000;
  await time.flush();
  offline = false;
  await time.flush();
  await time.flush();
  time.clock.setVisible(false);
  now += 200000;
  time.clock.setVisible(true);
  now += 120000;
  await time.flush();
  expect(times).toEqual([95000, 155000]);
});
