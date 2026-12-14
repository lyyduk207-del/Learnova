import { test } from "node:test";
import assert from "node:assert/strict";
import { can, hasRoleAtLeast, isRole } from "./roles.ts";

test("thứ bậc vai trò", () => {
  assert.equal(hasRoleAtLeast("super_admin", "admin"), true);
  assert.equal(hasRoleAtLeast("admin", "super_admin"), false);
  assert.equal(hasRoleAtLeast("student", "teacher"), false);
  assert.equal(hasRoleAtLeast(null, "guest"), false);
  assert.equal(hasRoleAtLeast(undefined, "student"), false);
});

test("quyền theo vai trò", () => {
  assert.equal(can("student", "exam.take"), true);
  assert.equal(can("student", "library.write"), true);
  assert.equal(can("student", "exam.manage"), false);
  assert.equal(can("student", "users.manage"), false);
  assert.equal(can("teacher", "course.manage"), true);
  assert.equal(can("admin", "ai.configure"), false);
  assert.equal(can("super_admin", "system.manage"), true);
  assert.equal(can("guest", "library.read"), false);
  assert.equal(can(null, "library.read"), false);
});

test("isRole từ chối giá trị lạ", () => {
  assert.equal(isRole("super_admin"), true);
  assert.equal(isRole("root"), false);
  assert.equal(isRole(undefined), false);
});
