import { describe, expect, it } from "vitest";
import { seedTargetProblem } from "./guard";

describe("seedTargetProblem", () => {
  it("allows local databases", () => {
    for (const uri of [
      "mongodb://127.0.0.1:27017/scoutboard",
      "mongodb://localhost/scoutboard?replicaSet=rs0",
      "mongodb://user:pw@localhost:27019,127.0.0.1:27020/x",
      "mongodb://[::1]:27017/x",
    ]) {
      expect(seedTargetProblem({ MONGODB_URI: uri })).toBeNull();
    }
  });

  it("refuses remote databases unless DEMO_MODE=true", () => {
    const remote = "mongodb+srv://app:secret@cluster0.example.mongodb.net/scoutboard";
    expect(seedTargetProblem({ MONGODB_URI: remote })).toMatch(/DEMO_MODE=true/);
    expect(seedTargetProblem({ MONGODB_URI: remote, DEMO_MODE: "false" })).toMatch(/Refusing/);
    expect(seedTargetProblem({ MONGODB_URI: remote, DEMO_MODE: "true" })).toBeNull();
  });

  it("is not fooled by a local name in the credentials or a mixed host list", () => {
    expect(
      seedTargetProblem({ MONGODB_URI: "mongodb://localhost:pw@db.example.com/x" }),
    ).not.toBeNull();
    expect(
      seedTargetProblem({ MONGODB_URI: "mongodb://localhost:27017,db.example.com:27017/x" }),
    ).not.toBeNull();
  });

  it("requires a URI", () => {
    expect(seedTargetProblem({})).toMatch(/MONGODB_URI/);
  });
});
