import { execFile } from "node:child_process";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const artifact = (name: string): string => join(process.cwd(), "deploy", "nuc", name);

describe("factual production monitoring artifacts", () => {
  it("probes the required factual contracts without sensitive metric labels", async () => {
    const script = await readFile(artifact("monitor-factual.sh"), "utf8");
    for (const metric of [
      "dsa_seats_public_route_healthy",
      "dsa_seats_public_body_contract_healthy",
      "dsa_seats_expected_release_healthy",
      "dsa_seats_synthetic_content_detected",
      "dsa_seats_caddy_route_healthy",
      "dsa_seats_origin_route_healthy",
      "dsa_seats_component_healthy",
      "dsa_seats_database_probe_healthy",
      "dsa_seats_validation_gate_healthy",
      "dsa_seats_ingestion_runs",
      "dsa_seats_map_integrity_failures",
      "dsa_seats_map_route_healthy",
      "dsa_seats_monitor_last_run_unixtime",
    ]) expect(script).toContain(metric);
    expect(script).toContain("/run/secrets/db_preflight_password");
    expect(script).toContain("dsa_seats_preflight_login");
    expect(script).toContain('grep -Fq "Synthetic"');
    expect(script).not.toContain('local name=$1 url=$2 host_header=${3:-} body=');
    expect(script).toContain('[[ -d "$metric_dir" ]] || install -d -m 0755 "$metric_dir"');
    expect(script).not.toMatch(/address|correction|donor|credential|password"}/i);
    expect(script).not.toMatch(/printf 'dsa_seats_[^']*\{[^']*release_id=/);
  });

  it("exits zero when every check passes, and names the failing checks when every attempt fails", async () => {
    const bin = await mkdtemp(join(tmpdir(), "left-field-monitor-"));
    try {
      const tool = async (name: string, body: string): Promise<void> => { await writeFile(join(bin, name), `#!/bin/bash\n${body}`); await chmod(join(bin, name), 0o755); };
      await tool("docker", `if [[ $1 == inspect ]]; then echo healthy; elif [[ "$*" == *nationwide_validation_gates* ]]; then echo rel_x,1,0,0,0,0,0; fi\n`);
      await tool("curl", `while (($#)); do case $1 in --output) out=$2; shift 2;; --dump-header|--write-out|--max-time|--header) shift 2;; --*) shift;; *) url=$1; shift;; esac; done
if [[ $url == */maps/* ]]; then printf 404; exit; fi
# Only a page that reads the database prints the release label.
{ printf '%011000d' 0; [[ $url == */methodology ]] && echo "$PAGE_LABEL"; } > "$out"; printf 200\n`);
      const monitor = (pageLabel: string) => promisify(execFile)("bash", [artifact("monitor-factual.sh")], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, METRIC_FILE: join(bin, "factual.prom"), EXPECTED_RELEASE_ID: "rel_x", EXPECTED_RELEASE_LABEL: "Release One", PAGE_LABEL: pageLabel, ATTEMPTS: "1" } });
      await expect(monitor("Release One")).resolves.toMatchObject({ stderr: "" });
      await expect(monitor("Release Two")).rejects.toMatchObject({ code: 1, stderr: "attempt 1 of 1 failed: public page content, release identity, Caddy route, origin route\n" });
    } finally { await rm(bin, { recursive: true, force: true }); }
  });

  it("schedules a hardened one-shot probe with an explicit release environment", async () => {
    const [service, timer] = await Promise.all([
      readFile(artifact("dsa-seats-factual-monitor.service"), "utf8"),
      readFile(artifact("dsa-seats-factual-monitor.timer"), "utf8"),
    ]);
    for (const control of ["EnvironmentFile=/etc/dsa-seats-factual-monitor.env", "NoNewPrivileges=true", "ProtectSystem=strict", "PrivateTmp=true"]) expect(service).toContain(control);
    expect(timer).toContain("OnUnitActiveSec=1min");
    expect(timer).toContain("Persistent=true");
  });

  it("schedules the snapshot restore drill without touching the lifecycle drill", async () => {
    const [service, timer] = await Promise.all([
      readFile(artifact("dsa-seats-snapshot-restore-drill.service"), "utf8"),
      readFile(artifact("dsa-seats-snapshot-restore-drill.timer"), "utf8"),
    ]);
    expect(service).toContain("ExecStart=/usr/local/sbin/dsa-seats-factual-restore-drill.sh --snapshot-only\n");
    expect(timer).toContain("OnCalendar=Wed *-*-* 11:05:00");
    expect(timer).toContain("Persistent=false");
  });

  it("includes factual monitoring configuration in the encrypted recovery set", async () => {
    const backup = await readFile(artifact("backup-factual.sh"), "utf8");
    for (const recoveryFile of [
      "monitor-factual.sh",
      "dsa-seats-factual-monitor.service",
      "dsa-seats-factual-monitor.timer",
      "dsa-seats-factual-monitor.env",
      "dsa_seats_factual.prom",
    ]) expect(backup).toContain(recoveryFile);
    expect(backup).not.toMatch(/prometheus/i);
  });
});
