import { test, beforeEach, afterAll } from "vite-plus/test";
import assert from "node:assert/strict";
import { setupIsolatedBackend, cleanupIsolatedState } from "../helpers/backendTestHarness.ts";

const [isolatedState, { db }, follows] = await setupIsolatedBackend(
  "podcast-notify",
  () => import("../../backend/config/db-sqlite.ts"),
  () => import("../../backend/services/podcasts/follows.ts"),
);

beforeEach(() => {
  db.exec("DELETE FROM podcasts; DELETE FROM users");
  db.exec(`
    INSERT INTO users (id, username, password_hash) VALUES (1, 'a', 'x'), (2, 'b', 'x'), (3, 'c', 'x');
    INSERT INTO podcasts (id, title, created_at) VALUES (1, 'The Show', 0);
    INSERT INTO podcast_sources (podcast_id, feed_url) VALUES (1, 'https://example.com/feed.xml');
    INSERT INTO podcast_follows (user_id, podcast_id, followed_at, notify) VALUES (1, 1, 0, 1), (2, 1, 0, 0);
  `);
});

afterAll(async () => {
  await cleanupIsolatedState(isolatedState);
});

test("the notify flag is stored per follow and can be turned on", () => {
  follows.followPodcast(3, 1);
  assert.equal(follows.getFollow(3, 1)?.notify, 0);
  follows.updateFollowSettings(3, 1, { notify: true });
  assert.equal(follows.getFollow(3, 1)?.notify, 1);
});
