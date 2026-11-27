import mongoose from "mongoose";
import "../src/config/env.js";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { User, Organization, Membership, Subscription, Workspace, Project, ProjectMembership, Task, Comment, Notification } from "../src/models/index.js";
import { hashPassword } from "../src/modules/auth/auth.service.js";

const PASSWORD = "Password@123";
await connectDatabase();
if (await Organization.exists({ slug: "acme-studio" })) {
  console.log("Demo data already exists (organization acme-studio). Drop the database to re-seed.");
  await disconnectDatabase();
  process.exit(0);
}

const hash = await hashPassword(PASSWORD);
const people = [
  ["Aarav Sharma", "owner@acme.test", "OWNER", "Founder", "#0f7b8a"],
  ["Diya Patel", "admin@acme.test", "ADMIN", "Operations lead", "#7a5af8"],
  ["Kabir Singh", "manager@acme.test", "MANAGER", "Product manager", "#c2410c"],
  ["Meera Nair", "employee@acme.test", "EMPLOYEE", "Frontend engineer", "#3b6fd8"],
  ["Rohan Gupta", "employee2@acme.test", "EMPLOYEE", "Backend engineer", "#0e9f6e"],
  ["Sana Khan", "viewer@acme.test", "VIEWER", "Client stakeholder", "#b5179e"],
];
const users = [];
for (const [name, email, , , avatarColor] of people) users.push(await User.create({ name, email, passwordHash: hash, avatarColor }));
const org = await Organization.create({ name: "Acme Studio", slug: "acme-studio", description: "A product studio building web and mobile apps.", createdBy: users[0]._id });
for (let i = 0; i < users.length; i += 1) await Membership.create({ organizationId: org._id, userId: users[i]._id, role: people[i][2], jobTitle: people[i][3] });
await Subscription.create({ organizationId: org._id, planCode: "pro", status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 30 * 86400000), provider: "simulated" });

const ws = await Workspace.create({ organizationId: org._id, name: "Product", slug: "product", description: "Customer-facing products", color: "#0f7b8a", createdBy: users[0]._id });
const ws2 = await Workspace.create({ organizationId: org._id, name: "Internal", slug: "internal", description: "Operations and tooling", color: "#7a5af8", createdBy: users[0]._id });

const day = 86400000;
const mkProject = async (workspace, name, key, description, color, memberIdx) => {
  const p = await Project.create({ organizationId: org._id, workspaceId: workspace._id, name, key, description, color, createdBy: users[2]._id });
  for (const i of memberIdx) await ProjectMembership.create({ organizationId: org._id, projectId: p._id, userId: users[i]._id, accessLevel: i === 2 ? "MANAGER" : "MEMBER" });
  return p;
};
const web = await mkProject(ws, "Website Revamp", "WEB", "Redesign the marketing site with a faster, clearer structure.", "#0f7b8a", [2, 3, 4]);
const app = await mkProject(ws, "Mobile App", "APP", "Ship the first public release of the customer mobile app.", "#3b6fd8", [2, 3, 4]);
const ops = await mkProject(ws2, "Hiring Pipeline", "HIRE", "Track open roles and interview loops.", "#c2410c", [1, 2]);

const taskSeed = [
  [web, "Audit current site navigation", "DONE", "MEDIUM", 3, -6, ["research"]],
  [web, "Design new homepage hero", "IN_REVIEW", "HIGH", 3, 1, ["design"]],
  [web, "Build pricing page", "IN_PROGRESS", "HIGH", 4, 3, ["frontend"]],
  [web, "Set up analytics events", "TODO", "MEDIUM", 4, 6, ["tracking"]],
  [web, "Fix mobile menu overlap", "IN_PROGRESS", "URGENT", 3, -1, ["bug"]],
  [web, "Write launch announcement", "TODO", "LOW", null, 10, ["content"]],
  [app, "Implement onboarding flow", "IN_PROGRESS", "HIGH", 3, 2, ["frontend"]],
  [app, "Push notification service", "TODO", "HIGH", 4, 5, ["backend"]],
  [app, "Offline mode for task list", "TODO", "MEDIUM", null, 14, []],
  [app, "App Store screenshots", "DONE", "LOW", 3, -3, ["design"]],
  [app, "Crash reporting setup", "IN_REVIEW", "MEDIUM", 4, 0, ["backend"]],
  [ops, "Draft job description: Designer", "DONE", "MEDIUM", 1, -8, []],
  [ops, "Schedule interview loop", "IN_PROGRESS", "HIGH", 1, 1, []],
];
const seqs = new Map();
const created = [];
let pos = 1000;
for (const [project, title, status, priority, who, dueIn, labels] of taskSeed) {
  const n = (seqs.get(String(project._id)) || 0) + 1;
  seqs.set(String(project._id), n);
  created.push(await Task.create({
    organizationId: org._id, projectId: project._id, number: n, key: `${project.key}-${n}`, title, status, priority, labels,
    assigneeId: who === null ? null : users[who]._id, reporterId: users[2]._id, dueAt: new Date(Date.now() + dueIn * day),
    position: (pos += 1000), completedAt: status === "DONE" ? new Date(Date.now() - 2 * day) : undefined,
    description: "Add details, acceptance criteria and links here.",
  }));
}
for (const [id, n] of seqs) await Project.updateOne({ _id: id }, { $set: { taskSeq: n } });
await Comment.create({ organizationId: org._id, taskId: created[1]._id, authorId: users[2]._id, body: "Looks good. Can we try a shorter headline before we lock this?", mentions: [users[3]._id] });
await Comment.create({ organizationId: org._id, taskId: created[1]._id, authorId: users[3]._id, body: "Sure, I will share two options by tomorrow." });
await Notification.create({ organizationId: org._id, recipientId: users[3]._id, type: "task.assigned", title: "Kabir Singh assigned you WEB-5", body: "Fix mobile menu overlap", link: `/app/acme-studio/tasks/${created[4]._id}`, actorId: users[2]._id });

console.log("\nDemo data created. Sign in at the app with any of these (password: " + PASSWORD + "):");
for (const [name, email, role] of people) console.log(`  ${role.padEnd(9)} ${email.padEnd(22)} ${name}`);
await disconnectDatabase();
void mongoose;
