import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal } from "../../components/modals/Modal";
import { apiFetch } from "../runtime";
import { setProxyRules, type MatchType, type ProxyRule } from "../proxy";
import type { ExtPanelProps } from "../types";
import { DataPlaneStatus } from "./DataPlaneStatus";

type TestResult = {
  matched: boolean,
  rule?: { id: string, name: string },
  target?: string,
  status?: number,
  durationMs?: number,
  error?: string,
};

const MATCH_TYPES: MatchType[] = ["prefix", "host", "glob", "regex"];
const SCOPES = ["all", "style", "tiles", "sprites", "glyphs"];

function newRule(): ProxyRule {
  return {
    id: `rule-${Math.random().toString(36).slice(2, 8)}`,
    name: "",
    enabled: true,
    scope: "all",
    match: { type: "prefix", value: "" },
    target: { kind: "remote", baseURL: "", stripPrefix: false, replacePrefix: "" },
    headers: { set: {}, remove: [] },
    query: { set: {}, remove: [] },
    timeoutMs: 15000,
  };
}

export const ProxyPanel = (props: ExtPanelProps) => {
  const { t } = useTranslation();
  const [rules, setRules] = useState<ProxyRule[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [testUrl, setTestUrl] = useState("");
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!props.isOpen) {
      return;
    }
    let cancelled = false;
    setError("");
    setMessage("");
    apiFetch<{ rules?: ProxyRule[] }>("/api/proxy/rules")
      .then(body => {
        if (!cancelled) {
          setRules(body.rules ?? []);
        }
      })
      .catch((problem: unknown) => {
        if (!cancelled) {
          setError(String(problem));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [props.isOpen]);

  const editing = rules.find(rule => rule.id === editingId) ?? null;

  const updateRule = (next: ProxyRule) => {
    setRules(current => current.map(rule => (rule.id === next.id ? next : rule)));
    setMessage("");
  };

  const moveRule = (id: string, delta: number) => {
    setRules(current => {
      const index = current.findIndex(rule => rule.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= current.length) {
        return current;
      }
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setMessage("");
  };

  const removeRule = (id: string) => {
    setRules(current => current.filter(rule => rule.id !== id));
    setEditingId(current => (current === id ? null : current));
    setMessage("");
  };

  const addRule = () => {
    const rule = newRule();
    setRules(current => [...current, rule]);
    setEditingId(rule.id);
    setMessage("");
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const body = await apiFetch<{ rules?: ProxyRule[] }>("/api/proxy/rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules }),
      });
      const saved = body.rules ?? [];
      setRules(saved);
      setProxyRules(saved);
      setMessage(t("Rules saved"));
    } catch (problem) {
      setError(String(problem));
    } finally {
      setBusy(false);
    }
  };

  const runTest = async () => {
    setBusy(true);
    setError("");
    setTestResult(null);
    try {
      setTestResult(await apiFetch<TestResult>("/api/proxy/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: testUrl }),
      }));
    } catch (problem) {
      setError(String(problem));
    } finally {
      setBusy(false);
    }
  };

  return <Modal
    data-wd-key="ext:proxy"
    isOpen={props.isOpen}
    onOpenToggle={props.onOpenToggle}
    title={t("Request Proxy")}
  >
    <div className="maputnik-ext-panel">
      <DataPlaneStatus />
      <p className="maputnik-ext-muted">
        {t("Requests matching a rule below are fetched by the desktop app, which is how origins the browser cannot read, and credentials that must stay out of the page, keep working. Rules apply in order.")}
      </p>

      <div className="maputnik-ext-row">
        <button className="maputnik-button" data-wd-key="ext:proxy.add" onClick={addRule}>
          {t("Add rule")}
        </button>
        <button
          className="maputnik-button maputnik-button-green"
          data-wd-key="ext:proxy.save"
          onClick={save}
          disabled={busy}
        >
          {t("Save rules")}
        </button>
        {message && <span className="maputnik-ext-ok" data-wd-key="ext:proxy.message">{message}</span>}
      </div>

      {rules.length === 0
        ? <p className="maputnik-ext-muted" data-wd-key="ext:proxy.empty">{t("No rules yet.")}</p>
        : <table className="maputnik-ext-table">
          <thead>
            <tr>
              <th>{t("On")}</th>
              <th>{t("Name")}</th>
              <th>{t("Match")}</th>
              <th>{t("Target")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rules.map((rule, index) => <tr key={rule.id} data-wd-key={`ext:proxy.rule:${rule.id}`}>
              <td>
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={event => updateRule({ ...rule, enabled: event.target.checked })}
                />
              </td>
              <td>{rule.name || <span className="maputnik-ext-muted">{t("untitled")}</span>}</td>
              <td><code>{rule.match.type}: {rule.match.value}</code></td>
              <td><code>{rule.target.baseURL}</code></td>
              <td>
                <button className="maputnik-button" onClick={() => setEditingId(rule.id)}>
                  {t("Edit")}
                </button>
                <button className="maputnik-button" disabled={index === 0} onClick={() => moveRule(rule.id, -1)}>
                  {t("Up")}
                </button>
                <button className="maputnik-button" disabled={index === rules.length - 1} onClick={() => moveRule(rule.id, 1)}>
                  {t("Down")}
                </button>
                <button className="maputnik-button" onClick={() => removeRule(rule.id)}>
                  {t("Delete")}
                </button>
              </td>
            </tr>)}
          </tbody>
        </table>}

      {editing && <RuleForm key={editing.id} rule={editing} onChange={updateRule} />}

      <h3>{t("Try a URL")}</h3>
      <div className="maputnik-ext-row">
        <input
          type="text"
          className="maputnik-ext-input"
          data-wd-key="ext:proxy.test.input"
          placeholder="https://tiles.example.com/0/0/0.pbf"
          value={testUrl}
          onChange={event => setTestUrl(event.target.value)}
        />
        <button
          className="maputnik-button"
          data-wd-key="ext:proxy.test"
          onClick={runTest}
          disabled={busy || testUrl === ""}
        >
          {t("Test")}
        </button>
      </div>
      {testResult && <p data-wd-key="ext:proxy.test.result">
        {testResult.matched
          ? <span className="maputnik-ext-ok">
            {t("Matched {{name}} → {{target}}", { name: testResult.rule?.name, target: testResult.target })}
            {typeof testResult.status === "number" && ` (${testResult.status}, ${testResult.durationMs} ms)`}
            {testResult.error && <span className="maputnik-ext-error"> {testResult.error}</span>}
          </span>
          : <span className="maputnik-ext-muted">{t("No rule matches this URL")}</span>}
      </p>}
      {error && <p className="maputnik-ext-error" data-wd-key="ext:proxy.error">{error}</p>}
    </div>
  </Modal>;
};

type RuleFormProps = {
  rule: ProxyRule,
  onChange(next: ProxyRule): void,
};

const RuleForm = (props: RuleFormProps) => {
  const { t } = useTranslation();
  const [headersText, setHeadersText] = useState(JSON.stringify(props.rule.headers?.set ?? {}));
  const [queryText, setQueryText] = useState(JSON.stringify(props.rule.query?.set ?? {}));
  const [problem, setProblem] = useState("");

  const patch = (next: Partial<ProxyRule>) => props.onChange({ ...props.rule, ...next });

  const applyJSON = () => {
    try {
      const headers = JSON.parse(headersText || "{}") as Record<string, string>;
      const query = JSON.parse(queryText || "{}") as Record<string, string>;
      props.onChange({
        ...props.rule,
        headers: { ...props.rule.headers, set: headers },
        query: { ...props.rule.query, set: query },
      });
      setProblem("");
    } catch {
      setProblem(t("Headers and query must be a JSON object of strings"));
    }
  };

  return <fieldset className="maputnik-ext-form" data-wd-key="ext:proxy.form">
    <label>{t("Name")}</label>
    <input
      type="text"
      data-wd-key="ext:proxy.form.name"
      value={props.rule.name}
      onChange={event => patch({ name: event.target.value })}
    />

    <label>{t("Applies to")}</label>
    <select
      data-wd-key="ext:proxy.form.scope"
      value={props.rule.scope}
      onChange={event => patch({ scope: event.target.value })}
    >
      {SCOPES.map(scope => <option key={scope} value={scope}>{scope}</option>)}
    </select>

    <label>{t("Match type")}</label>
    <select
      data-wd-key="ext:proxy.form.matchType"
      value={props.rule.match.type}
      onChange={event => patch({ match: { ...props.rule.match, type: event.target.value as MatchType } })}
    >
      {MATCH_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
    </select>

    <label>{t("Match value")}</label>
    <input
      type="text"
      data-wd-key="ext:proxy.form.matchValue"
      value={props.rule.match.value}
      onChange={event => patch({ match: { ...props.rule.match, value: event.target.value } })}
    />

    <label>{t("Target base URL")}</label>
    <input
      type="text"
      data-wd-key="ext:proxy.form.target"
      value={props.rule.target.baseURL}
      onChange={event => patch({ target: { ...props.rule.target, baseURL: event.target.value } })}
    />

    <label>{t("Replace prefix")}</label>
    <input
      type="text"
      value={props.rule.target.replacePrefix ?? ""}
      onChange={event => patch({ target: { ...props.rule.target, replacePrefix: event.target.value } })}
    />

    <label>{t("Strip prefix")}</label>
    <input
      type="checkbox"
      checked={props.rule.target.stripPrefix ?? false}
      onChange={event => patch({ target: { ...props.rule.target, stripPrefix: event.target.checked } })}
    />

    <label>{t("Timeout (ms)")}</label>
    <input
      type="number"
      value={props.rule.timeoutMs ?? 15000}
      onChange={event => patch({ timeoutMs: Number(event.target.value) })}
    />

    <label>{t("Headers (JSON)")}</label>
    <textarea value={headersText} onChange={event => setHeadersText(event.target.value)} />

    <label>{t("Query (JSON)")}</label>
    <textarea value={queryText} onChange={event => setQueryText(event.target.value)} />

    <label />
    <div className="maputnik-ext-row">
      <button className="maputnik-button" data-wd-key="ext:proxy.form.apply" onClick={applyJSON}>
        {t("Apply")}
      </button>
      {problem && <span className="maputnik-ext-error">{problem}</span>}
    </div>
  </fieldset>;
};
