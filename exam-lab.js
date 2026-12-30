// Practice exam labs: a terminal on the CLI lab's simulator (cli-lab/devsim.js, which needs cli-lab/match.js). The prompt
// follows what you type, as on a router: R1# then R1(config)# then R1(config-if)# and so on. Grading replays your lines on a
// fresh device and runs each check's show command on it, so any correct way of meeting the requirement passes.
const LAB = (() => {
  const low = s => String(s || "").toLowerCase();
  // a keyword typed in full or shortened to at least min letters (IOS accepts any unambiguous prefix; these are the usual ones)
  const kw = (t, w, min) => !!t && low(t).length >= (min || 1) && w.startsWith(low(t));
  const SUFFIX = { user: ">", exec: "#" };
  const promptOf = (host, mode) => host + (SUFFIX[mode] || `(${mode})#`);
  // a global configuration command, which IOS runs from any configuration submode, leaving the submode. Words that are
  // also submode commands are told apart by the word after them (logging synchronous is a line command, clock rate an
  // interface one, cdp enable and spanning-tree portfast interface ones)
  function isGlobal(t) {
    const [a, b, c, e] = t.map(low);
    if (!a) return false;
    if (kw(a, "no", 2) && t.length > 1) return isGlobal(t.slice(1));
    if (["hostname", "username", "banner", "access-list", "ntp", "snmp-server", "crypto", "aaa", "vtp", "boot", "monitor", "errdisable", "enable"].some(w => kw(a, w, Math.min(4, w.length)))) return true;
    if (kw(a, "service", 4) && b && !/^(instance|policy)/.test(b)) return true;
    if (kw(a, "ip", 2) && b) {
      if (["route", "domain", "domain-name", "domain-lookup", "name-server", "host", "default-gateway", "routing", "ssh", "scp", "http"].some(w => kw(b, w, 2))) return true;
      if (kw(b, "nat", 3)) return !!c && (kw(c, "pool", 2) || (kw(c, "inside", 2) && !!e && kw(e, "source", 2)));
      if (kw(b, "dhcp", 2)) return !!c && kw(c, "excluded-address", 2);
      return false;
    }
    if (kw(a, "logging", 3)) return !b || !kw(b, "synchronous", 2);
    if (kw(a, "clock", 3)) return !!b && (kw(b, "timezone", 2) || kw(b, "summer-time", 2));
    if (kw(a, "cdp", 3) || kw(a, "lldp", 3)) return !!b && kw(b, "run", 2);
    if (kw(a, "spanning-tree", 4)) return !!b && (kw(b, "mode", 2) || kw(b, "vlan", 2) || (kw(b, "portfast", 4) && !!c && kw(c, "default", 3)));
    if (kw(a, "ipv6", 4)) return !!b && (kw(b, "unicast-routing", 2) || kw(b, "route", 5));
    return false;
  }
  const SUBMODE = m => /^config-|^dhcp-config$/.test(m);
  // the mode a line leads to
  function nextMode(mode, t) {
    if (!t.length) return mode;
    const [a, b, c] = t;
    if (mode === "user") return kw(a, "enable", 2) ? "exec" : mode;
    if (mode === "exec") return kw(a, "configure", 4) && (!b || kw(b, "terminal")) ? "config" : kw(a, "disable", 4) ? "user" : mode;
    if (kw(a, "end", 3)) return "exec";
    if (kw(a, "do", 2)) return mode;
    if (kw(a, "exit", 3)) return mode === "config" ? "exec" : mode === "config-pmap-c" ? "config-pmap" : "config";
    if (kw(a, "interface", 3)) return b && kw(b, "range", 3) ? "config-if-range" : /\.\d+$/.test(t.slice(1).join("")) ? "config-subif" : "config-if";
    if (kw(a, "router", 3) && b && (kw(b, "ospf", 2) || kw(b, "eigrp", 2) || kw(b, "rip", 2))) return "config-router";
    if (kw(a, "ipv6", 4) && b && kw(b, "router", 3)) return "config-rtr";
    if (kw(a, "line", 2)) return "config-line";
    if (kw(a, "vlan", 2) && /^\d/.test(b || "")) return "config-vlan";
    if (kw(a, "ip", 2) && b && kw(b, "access-list", 8)) return c && kw(c, "extended", 2) ? "config-ext-nacl" : c && kw(c, "standard", 2) ? "config-std-nacl" : mode;
    if (kw(a, "ip", 2) && b && kw(b, "dhcp", 2) && c && kw(c, "pool", 2)) return "dhcp-config";
    if (kw(a, "class-map", 7)) return "config-cmap";
    if (kw(a, "policy-map", 8)) return "config-pmap";
    if (mode === "config-pmap" && kw(a, "class", 5)) return "config-pmap-c";
    if (kw(a, "tacacs", 3) && b && kw(b, "server", 3)) return "config-server-tacacs";
    if (kw(a, "radius", 3) && b && kw(b, "server", 3)) return "config-radius-server";
    if (SUBMODE(mode) && isGlobal(t)) return "config";   // IOS runs it in global configuration and leaves the submode
    return mode;
  }
  // a terminal: the devices, each with its own host name and mode; step() runs one line on the device in use and returns what it
  // prints. A lab has one device (q.dev). A troubleshooting ticket (q.pre) may have several (q.devs), and starts with its fault:
  // the lines in q.pre, as [prompt, line], are configured before you begin and are not part of your answer.
  function terminal(q, preset) {
    const devs = q.devs || [q.dev], sol = q.sol || [], ticket = !!q.pre;
    const keyOf = p => hostOf(p);
    let dev0;
    if (ticket) dev0 = DEV.create(devs[0], [], devs);   // the example network as it is, then the fault on top
    else {
      // a lab's device is set up from the model answer's lines, as each CLI lab drill is, so its interfaces fit the task
      const prompts = []; let host = hostOf(q.dev), mode = modeOfPrompt(q.dev);
      for (const l of sol) { prompts.push(promptOf(host, mode)); const t = DEV.words(l); host = renamed(host, mode, t); mode = nextMode(mode, t); }
      dev0 = DEV.create(q.dev, sol, prompts.length ? prompts : [q.dev]);
    }
    const sess = {}; devs.forEach(p => { sess[keyOf(p)] = { host: hostOf(p), mode: modeOfPrompt(p) }; });
    // the lab's hidden setup (a fault to find) runs quietly: its console lines would give the fault away
    for (const [p, l] of q.pre || []) { try { DEV.run(dev0, modeOfPrompt(p), l, p, { quiet: true }); } catch (e) { /* a fault line the model does not know is skipped */ } }
    const st = { dev: dev0, active: keyOf(devs[0]), lines: [], devs: devs.map(keyOf), multi: devs.length > 1 };
    st.prompt = k => { const x = sess[k || st.active]; return promptOf(x.host, x.mode); };
    st.use = k => { if (sess[k]) st.active = k; };
    st.step = line => {
      const x = sess[st.active], p = promptOf(x.host, x.mode), t = DEV.words(line);
      if (!t.length) return { prompt: p, out: [] };
      st.lines.push(st.multi ? [st.active, line] : line);
      let out = [];
      // a global command typed in a submode runs in global configuration, as on a router (the submode is left first)
      const up = SUBMODE(x.mode) && isGlobal(t) && nextMode(x.mode, t) === "config";
      if (up) { try { DEV.run(st.dev, x.mode, "exit", p, { quiet: true }); } catch (e) { /* never break a lab */ } }
      try { out = DEV.run(st.dev, up ? "config" : x.mode, line, p) || []; } catch (e) { out = []; }
      if (out.sim === false) out = [`% This practice lab does not model "${line.trim()}".`];
      x.host = renamed(x.host, x.mode, t); x.mode = nextMode(x.mode, t);
      return { prompt: p, out: Array.from(out) };
    };
    // replay saved lines: a plain line runs on the device in use, [device, line] on that device
    for (const e of preset || []) { if (Array.isArray(e)) { st.use(e[0]); st.step(e[1]); } else st.step(e); }
    st.use(keyOf(devs[0]));
    return st;
  }
  const hostOf = p => (String(p).match(/^([A-Za-z][\w-]*)/) || [, "R1"])[1];
  const modeOfPrompt = p => { const m = String(p).match(/\(([a-z0-9-]+)\)#\s*$/i); return m ? m[1] : /#\s*$/.test(p) ? "exec" : "user"; };
  const renamed = (host, mode, t) => /^config/.test(mode) && kw(t[0], "hostname", 4) && t[1] ? t[1] : host;
  // grade: replay the lines on a fresh device, then run each check; returns one true or false per check
  function grade(q, lines) {
    const st = terminal(q, lines || []);
    return q.checks.map(ch => {
      // a check runs on the device it names (a ticket can have several), at the privileged EXEC prompt
      let out = "";
      const k = ch.dev || st.devs[0];
      // the grader's own show commands leave the learner's console as it is (waiting log lines stay for the learner)
      try { out = Array.from(DEV.run(st.dev, "exec", ch.show, k + "#", { quiet: true }) || []).join("\n"); } catch (e) { out = ""; }
      const hit = new RegExp(ch.re, "m").test(out);
      return ch.not ? !hit : hit;   // not: passes when the output does not show it (a wrong line that must be gone)
    });
  }
  return { terminal, grade, nextMode, promptOf, isGlobal };
})();
if (typeof module !== "undefined") module.exports = { LAB };
