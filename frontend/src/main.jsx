import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import Papa from "papaparse";
import api from "./api";
import "./styles.css";

const icons = {
  Overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Customers:
    "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M8.5 3a4 4 0 1 0 .01 0 M16 4a4 4 0 0 1 0 7.5 M18 14a5 5 0 0 1 4 5v2",
  Messages:
    "M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5A9 9 0 1 1 21 11.5Z M8 10h8 M8 14h5",
  Campaigns: "M3 9h5l12-5v15L8 14H3z M8 9v5 M5 14l2 7h4l-2-7",
  Templates: "M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h4",
  Exit: "M10 4H4v16h6 M9 12h12m-5-5 5 5-5 5",
  Search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  Service: "M14 4a6 6 0 0 0-7 8l-5 5 4 4 5-5a6 6 0 0 0 8-7l-4 4-4-4z",
  Stop: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M6 6l12 12",
};
function Icon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d={icons[name]} />
    </svg>
  );
}
function Brand() {
  return (
    <div className="brand">
      <i>BS</i>
      <div>
        Bhatia Sales<small>Kalka</small>
      </div>
    </div>
  );
}
function Login({ enter }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post(
        "/auth/login",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      localStorage.setItem("token", data.token);
      enter();
    } catch (err) {
      setError(
        err.response?.status === 401
          ? "Check your email and password."
          : "Unable to connect. Please try again.",
      );
      setBusy(false);
    }
  }
  return (
    <div className="login">
      <form className="panel" onSubmit={submit}>
        <Brand />
        <h1>Sign in</h1>
        <label>
          Email address
          <input type="email" name="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <span role="alert">{error}</span>}
        <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
const date = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "—";
const time = (v) =>
  new Date(v).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
const title = (s) => (s ? s[0] + s.slice(1).toLowerCase() : "—");
const pages = ["Overview", "Messages", "Customers", "Campaigns", "Templates"];
function App() {
  const [logged, setLogged] = useState(!!localStorage.getItem("token"));
  const [page, go] = useState("Overview"),
    [phone, select] = useState("");
  function exit() {
    localStorage.removeItem("token");
    setLogged(false);
    go("Overview");
    select("");
  }
  useEffect(() => {
    const id = api.interceptors.response.use(
      (r) => r,
      (e) => {
        if (e.response?.status === 401) exit();
        return Promise.reject(e);
      },
    );
    return () => api.interceptors.response.eject(id);
  }, []);
  if (!logged) return <Login enter={() => setLogged(true)} />;
  function open(p, number = "") {
    select(number);
    go(p);
  }
  return (
    <div className="app">
      <aside>
        <Brand />
        <nav>
          {pages.map((p) => (
            <button
              key={p}
              aria-current={p === page ? "page" : undefined}
              onClick={() => open(p)}
            >
              <Icon name={p} />
              {p}
            </button>
          ))}
        </nav>
        <button className="exit" onClick={exit}>
          <Icon name="Exit" />
          Sign out
        </button>
      </aside>
      <main>
        <header>
          <h1>{page}</h1>
          <small>{date(Date.now())}</small>
        </header>
        {page === "Overview" ? (
          <Overview open={open} />
        ) : page === "Messages" ? (
          <Messages phone={phone} select={select} />
        ) : page === "Customers" ? (
          <Customers />
        ) : (
          <Library key={page} templates={page === "Templates"} />
        )}
      </main>
    </div>
  );
}
function useData(url, interval = 0) {
  const [data, set] = useState(null),
    [error, fail] = useState(false),
    [revision, update] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      api
        .get(url, { signal: controller.signal })
        .then((r) => {
          set(r.data);
          fail(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) fail(true);
        });
    load();
    const id = interval && setInterval(load, interval);
    return () => {
      controller.abort();
      clearInterval(id);
    };
  }, [url, revision, interval]);
  const reload = () => update((n) => n + 1);
  return [
    data,
    error ? (
      <p role="alert">
        Unable to load data.{" "}
        <button className="link" onClick={reload}>
          Retry
        </button>
      </p>
    ) : !data ? (
      <p>Loading…</p>
    ) : null,
    reload,
  ];
}
function Search({ value, set, hint }) {
  return (
    <div className="search">
      <Icon name="Search" />
      <input
        type="search"
        aria-label={hint}
        placeholder={hint}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
function Person({ name, detail }) {
  return (
    <div className="person">
      <i>
        {name?.match(/[a-z]/i) ? (
          name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((x) => x[0])
            .join("")
            .toUpperCase()
        ) : (
          <Icon name="Customers" />
        )}
      </i>
      <div>
        <b>{name}</b>
        <small>{detail}</small>
      </div>
    </div>
  );
}
const label = (m) => m.customer?.name || m.to;
const threads = (items) =>
  Array.from(new Set(items.map((m) => m.to)), (n) =>
    items.find((m) => m.to === n),
  );
function Row({ m, click, active }) {
  return (
    <button className={"thread " + (active ? "selected" : "")} onClick={click}>
      <Person
        name={label(m)}
        detail={(m.direction === "INBOUND" ? "" : "You · ") + m.body}
      />
      <small>{time(m.createdAt)}</small>
    </button>
  );
}
function Overview({ open }) {
  const [stats, state] = useData("/customers/stats");
  const [items, loading] = useData("/whatsapp/messages", 20000);
  const [health, warning] = useData("/health");
  return (
    <>
      {state}
      <div className="stats">
        {[
          ["Customers", "Customers", "total"],
          ["Service", "Service opt-ins", "service"],
          ["Campaigns", "Marketing opt-ins", "marketing"],
          ["Stop", "Opted out", "opted"],
        ].map(([icon, text, key]) => (
          <section className="panel" key={key}>
            <i>
              <Icon name={icon} />
            </i>
            <strong>{stats?.[key] ?? "—"}</strong>
            <small>{text}</small>
          </section>
        ))}
      </div>
      <div className="overview">
        <section className="panel">
          <div className="bar">
            <h2>Recent conversations</h2>
            <button className="link" onClick={() => open("Messages")}>
              View all
            </button>
          </div>
          {loading ||
            (!items.length ? (
              <p>No messages yet.</p>
            ) : (
              threads(items)
                .slice(0, 5)
                .map((m) => (
                  <Row key={m.to} m={m} click={() => open("Messages", m.to)} />
                ))
            ))}
        </section>
        <div>
          <section className="panel">
            <h2>Service reminders</h2>
            {warning || (
              <>
                <p>
                  <span
                    className={
                      health.scheduler === "paused" ? "badge warn" : "badge"
                    }
                  >
                    {health.scheduler === "paused"
                      ? "Paused"
                      : health.scheduler}
                  </span>
                </p>
                <p>
                  A saved service date takes priority. Otherwise reminders start
                  30 days after purchase and repeat every 90 days. Checks run
                  hourly from 9 am to 6 pm IST for opted-in customers.
                </p>
                <button onClick={() => open("Customers")}>
                  Manage customers
                </button>
              </>
            )}
          </section>
          {health && health.mode !== "cloud" && (
            <p role="status">
              Simulation mode is on. Messages stay in the CRM.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
function Composer({ phone, latest, reload }) {
  const [body, setBody] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef(null);
  const until = Number(latest?.metadata?.timestamp) * 1000 + 86400000;
  if (!until || until <= Date.now())
    return (
      <div className="composer">
        <small>
          Free-text replies require a customer message within 24 hours. Wait for
          a new message or use an approved template.
        </small>
      </div>
    );
  async function send(e) {
    e.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    setError("");
    request.current ??= Array.from(
      crypto.getRandomValues(new Uint8Array(12)),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    try {
      await api.post("/whatsapp/reply", {
        to: phone,
        text: body,
        requestId: request.current,
      });
      request.current = null;
      setBody("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Connection lost. Check the conversation before retrying.",
      );
    } finally {
      setBusy(false);
      reload();
    }
  }
  return (
    <form className="composer" onSubmit={send}>
      <small>
        WhatsApp reply to +{phone} · Window closes {time(until)} IST
      </small>
      <div className="bar">
        <textarea
          aria-label="Reply"
          rows="2"
          maxLength={4096}
          placeholder="Write a reply…"
          disabled={busy}
          value={body}
          onChange={(e) => {
            request.current = null;
            setBody(e.target.value);
            setError("");
          }}
        />
        <button disabled={busy || !body.trim()}>
          {busy ? "Sending…" : "Send"}
        </button>
      </div>
      {error && <small role="alert">{error}</small>}
    </form>
  );
}
function Messages({ phone, select }) {
  const [items, state, reload] = useData("/whatsapp/messages", 15000),
    [q, set] = useState("");
  const [live, setLive] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function connect() {
      try {
        const res = await fetch(api.defaults.baseURL + "/whatsapp/events", {
          signal: controller.signal,
          headers: { Authorization: "Bearer " + localStorage.getItem("token") },
        });
        if (
          !res.ok ||
          !res.headers.get("content-type")?.includes("text/event-stream")
        )
          throw Error();
        const reader = res.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const frames = buffer.split("\n\n");
          buffer = frames.pop();
          if (frames.some((f) => f.startsWith("data:"))) {
            setLive(true);
            reload();
          }
        }
      } catch {
        /* Polling stays active while reconnecting. */
      }
      if (!controller.signal.aborted) {
        setLive(false);
        timer = setTimeout(connect, 5000);
      }
    }
    connect();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  const end = useRef(null);
  const chat = items?.filter((m) => m.to === phone) || [];
  useEffect(() => {
    if (end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [phone, chat[0]?._id]);
  if (!items) return state;
  const latest = chat.find((m) => m.direction === "INBOUND");
  const list = threads(
    items.filter((m) =>
      [label(m), m.to, m.body]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
    ),
  );
  return (
    <div className={"panel inbox " + (phone ? "opened" : "")}>
      <div className="list">
        <Search value={q} set={set} hint="Search recent messages" />
        {list.map((m) => (
          <Row
            key={m.to}
            m={m}
            active={phone === m.to}
            click={() => select(m.to)}
          />
        ))}
        {!list.length && <p>No conversations found.</p>}
      </div>
      {phone ? (
        <section className="chat">
          <div className="bar">
            <button className="link" onClick={() => select("")}>
              Back
            </button>
            <Person
              name={chat[0]?.customer?.name || phone}
              detail={
                state
                  ? "Refresh failed"
                  : live
                    ? "Live updates"
                    : "Checking every 15 seconds"
              }
            />
          </div>
          <div className="history" ref={end}>
            {chat
              .slice()
              .reverse()
              .map((m) => (
                <article
                  key={m._id}
                  className={m.direction === "INBOUND" ? "in" : "out"}
                >
                  {m.body}
                  <small>
                    {time(m.createdAt)} · {title(m.status)}
                  </small>
                  {m.status === "FAILED" && m.metadata?.errors?.[0] && (
                    <small role="alert">
                      Meta {m.metadata.errors[0].code} ·{" "}
                      {m.metadata.errors[0].error_data?.details?.includes(
                        "currency is not configured",
                      )
                        ? "Set the WhatsApp billing currency in Meta Business Settings before retrying."
                        : m.metadata.errors[0].title ||
                          "Check WhatsApp Manager for details."}
                    </small>
                  )}
                </article>
              ))}
          </div>
          <Composer key={phone} phone={phone} latest={latest} reload={reload} />
        </section>
      ) : (
        <p className="empty">Select a conversation to read messages.</p>
      )}
    </div>
  );
}

function Dialog({
  heading,
  close,
  save,
  children,
  action = "Save",
  wide = false,
  destructive = false,
  preview = false,
}) {
  const ref = useRef(null);
  const [busy, wait] = useState(false),
    [error, set] = useState("");
  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function submit(e) {
    e.preventDefault();
    wait(true);
    try {
      await save(Object.fromEntries(new FormData(e.currentTarget)));
      if (!preview) close();
    } catch (err) {
      set(
        err.response?.data?.message ||
          err.message ||
          "Could not save. Try again.",
      );
      wait(false);
    }
  }
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      aria-label={heading}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <h2>{heading}</h2>
        {children}
        {error && <span role="alert">{error}</span>}
        <div className="actions">
          <button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={close}
          >
            {preview ? "Close" : "Cancel"}
          </button>
          <button className={destructive ? "danger" : ""} disabled={busy}>
            {busy ? "Working…" : action}
          </button>
        </div>
      </form>
    </dialog>
  );
}
function Field({
  text,
  name,
  type = "text",
  optional = false,
  value,
  children,
}) {
  return (
    <label>
      {text}
      {children || (
        <input
          name={name}
          type={type}
          defaultValue={value}
          required={!optional}
        />
      )}
    </label>
  );
}
function Table({ cols, children }) {
  return (
    <div className="panel table">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function ReminderLanguage({ value = "en" }) {
  const [templates, state] = useData("/campaigns/templates?review=true");
  const hi = templates?.find((t) => t.name === "service_reminder_hinglish");
  return (
    <label>
      Reminder language
      <select name="reminderLanguage" defaultValue={value}>
        <option value="en">English</option>
        <option value="hi" disabled={!hi?.active && value !== "hi"}>
          Hinglish{" "}
          {hi?.active
            ? ""
            : hi?.reviewStatus
              ? "· " + title(hi.reviewStatus)
              : "· unavailable"}
        </option>
      </select>
      {state}
    </label>
  );
}
function CustomerForm({ customer = {} }) {
  const [phone, setPhone] = useState(customer.phone || "");
  const [service, setService] = useState(
    customer.lastServiceDate?.slice(0, 10) || "",
  );
  const [due, setDue] = useState(customer.nextServiceDate?.slice(0, 10) || "");
  const digits = phone.replace(/\D/g, "");
  const changed =
    customer.phone &&
    customer.phone !== (digits.length === 10 ? "91" + digits : digits);
  return (
    <>
      <div className="customer-fields">
        <Field text="Customer name" name="name" value={customer.name} />
        <Field text="WhatsApp number">
          <input
            type="tel"
            name="phone"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <Field
          text="Vehicle model"
          name="vehicleModel"
          value={customer.vehicleModel}
          optional={!!customer._id}
        />
        <Field
          text="Registration (optional)"
          name="registrationNumber"
          value={customer.registrationNumber}
          optional
        />
        <Field
          text="Purchase date"
          name="purchaseDate"
          type="date"
          value={customer.purchaseDate?.slice(0, 10)}
          optional={!!customer._id}
        />
        <Field text="Last completed service">
          <input
            type="date"
            name="lastServiceDate"
            value={service}
            onChange={(e) => {
              setService(e.target.value);
              setDue("");
            }}
          />
        </Field>
        <Field text="Service reminder date">
          <input
            type="date"
            name="nextServiceDate"
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </Field>
        <ReminderLanguage value={customer.reminderLanguage} />
      </div>
      <small>
        Changing the last service clears the reminder date. Leave it blank for
        automatic scheduling or choose a specific date.
      </small>
      <label>
        Notes
        <textarea
          name="notes"
          rows="2"
          defaultValue={customer.notes}
          maxLength={4000}
        />
      </label>
      {customer.optedOut ? (
        <p>This customer opted out of WhatsApp messages.</p>
      ) : changed ? (
        <p>
          Changing the number clears both permissions. Confirm consent with the
          new number before enabling messages again.
        </p>
      ) : (
        <fieldset className="permissions">
          <legend>WhatsApp permissions</legend>
          <label>
            <input
              type="checkbox"
              name="serviceOptIn"
              defaultChecked={customer.serviceOptIn}
            />{" "}
            Service reminders
          </label>
          <label>
            <input
              type="checkbox"
              name="marketingOptIn"
              defaultChecked={customer.marketingOptIn}
            />{" "}
            Marketing offers
          </label>
          <small>Only select permissions this customer has given.</small>
        </fieldset>
      )}
    </>
  );
}

function CustomerProfile({ customer: c }) {
  const consent = (flag) =>
    c.optedOut ? "Opted out" : flag ? "Allowed" : "Off";
  return (
    <dl className="profile">
      {[
        ["WhatsApp number", c.phone],
        ["Vehicle", c.vehicleModel],
        ["Registration", c.registrationNumber],
        ["Purchase date", date(c.purchaseDate)],
        ["Last service", date(c.lastServiceDate)],
        [
          "Reminder date",
          c.nextServiceDate ? date(c.nextServiceDate) : "Automatic schedule",
        ],
        [
          "Reminder language",
          c.reminderLanguage === "hi" ? "Hinglish" : "English",
        ],
        ["Service reminders", consent(c.serviceOptIn)],
        ["Marketing offers", consent(c.marketingOptIn)],
        ["Notes", c.notes],
      ].map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
function Customers() {
  const [q, set] = useState(""),
    [term, search] = useState(""),
    [modal, show] = useState(null),
    [notice, tell] = useState("");
  useEffect(() => {
    const id = setTimeout(() => search(q.trim()), 250);
    return () => clearTimeout(id);
  }, [q]);
  const [rows, state, reload] = useData(
    "/customers?search=" + encodeURIComponent(term),
  );
  const mode = modal?.mode;
  async function inspect(c, mode) {
    tell("");
    try {
      const { data } = await api.get("/customers/" + c._id);
      show({ ...data, mode });
    } catch {
      tell("Could not open this customer. Please refresh and try again.");
      reload();
    }
  }
  async function save(f) {
    if (mode === "view") {
      show({ ...modal, mode: "edit" });
      return;
    }
    if (mode === "delete") {
      await api.delete("/customers/" + modal._id);
      tell(modal.name + " deleted.");
    } else if (modal === "Import CSV") {
      const result = Papa.parse(await f.file.text(), {
        header: true,
        skipEmptyLines: "greedy",
      });
      if (
        result.errors.length ||
        !result.data.length ||
        !["name", "phone"].every((k) => result.meta.fields.includes(k))
      )
        throw Error(
          "Use a CSV with name and phone columns and check for incomplete rows.",
        );
      const { data } = await api.post("/customers/import", {
        rows: result.data,
      });
      tell(
        data.created +
          " added · " +
          data.updated +
          " updated · " +
          data.failed +
          " skipped",
      );
    } else if (modal === "Add customer" || mode === "edit") {
      f.phone = f.phone.replace(/[ +()-]/g, "");
      if (f.phone.length === 10) f.phone = "91" + f.phone;
      if (!/^\d{8,15}$/.test(f.phone))
        throw Error("Enter a valid phone number including the country code.");
      const payload = {
        ...f,
        serviceOptIn: !!f.serviceOptIn,
        marketingOptIn: !!f.marketingOptIn,
      };
      if (mode === "edit") {
        await api.put("/customers/" + modal._id, payload);
        tell(f.name + " updated.");
      } else {
        await api.post("/customers", payload);
        tell("Customer added.");
        set("");
      }
    } else if (modal.schedule) {
      await api.put("/customers/" + modal._id, {
        nextServiceDate: f.nextServiceDate || null,
        reminderLanguage: f.reminderLanguage,
        serviceOptIn: !modal.optedOut && !!f.serviceOptIn,
      });
      tell("Reminder settings saved for " + modal.name + ".");
    } else {
      await api.put("/customers/" + modal._id, { ...f, nextServiceDate: null });
      tell("Service date saved for " + modal.name + ".");
    }
    reload();
  }
  return (
    <>
      <div className="bar tools">
        <Search
          value={q}
          set={set}
          hint="Name, phone, vehicle or registration"
        />
        <div className="actions">
          <button className="secondary" onClick={() => show("Import CSV")}>
            Import CSV
          </button>
          <button onClick={() => show("Add customer")}>+ Add customer</button>
        </div>
      </div>
      {notice && <p role="status">{notice}</p>}
      {state ||
        (!rows.length ? (
          <p>No customers found.</p>
        ) : (
          <Table
            cols={[
              "Customer",
              "Vehicle",
              "Purchased",
              "Last service",
              "Reminder date",
              "Opt-ins",
              "Actions",
            ]}
          >
            {rows.map((c) => (
              <tr key={c._id}>
                <td data-label="Customer">
                  <button
                    className="link customer-name"
                    aria-label={"View " + c.name}
                    onClick={() => inspect(c, "view")}
                  >
                    <Person name={c.name} detail={c.phone} />
                  </button>
                </td>
                <td data-label="Vehicle">
                  {c.vehicleModel || "—"}
                  <small>{c.registrationNumber}</small>
                </td>
                <td data-label="Purchased">{date(c.purchaseDate)}</td>
                <td data-label="Last service">
                  <button className="link" onClick={() => show(c)}>
                    {c.lastServiceDate
                      ? date(c.lastServiceDate)
                      : "Record service"}
                  </button>
                </td>
                <td data-label="Reminder date">
                  <button
                    className="link"
                    onClick={() => show({ ...c, schedule: true })}
                  >
                    {c.nextServiceDate ? date(c.nextServiceDate) : "Set date"}
                  </button>
                </td>
                <td data-label="Opt-ins">
                  {c.optedOut
                    ? "Opted out"
                    : [
                        c.serviceOptIn && "Service",
                        c.marketingOptIn && "Marketing",
                      ]
                        .filter(Boolean)
                        .join(" · ") || "None"}
                </td>
                <td data-label="Actions">
                  <div className="customer-actions">
                    <button
                      className="link"
                      aria-label={"Edit " + c.name}
                      onClick={() => inspect(c, "edit")}
                    >
                      Edit
                    </button>
                    <button
                      className="link remove"
                      aria-label={"Delete " + c.name}
                      onClick={() => inspect(c, "delete")}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        ))}
      {rows?.length === 200 && (
        <p>Showing the latest 200 matches. Search to narrow the results.</p>
      )}
      {modal && (
        <Dialog
          key={mode || "default"}
          preview={mode === "view"}
          destructive={mode === "delete"}
          wide={mode === "edit" || modal === "Add customer"}
          close={() => show(null)}
          heading={
            mode === "delete"
              ? "Delete customer?"
              : mode === "edit"
                ? "Edit customer"
                : modal.name || modal
          }
          save={save}
          action={
            mode === "delete"
              ? "Delete customer"
              : mode === "view"
                ? "Edit customer"
                : modal === "Import CSV"
                  ? "Import"
                  : "Save"
          }
        >
          {mode === "view" ? (
            <CustomerProfile customer={modal} />
          ) : mode === "delete" ? (
            <>
              <Person name={modal.name} detail={modal.phone} />
              <p>
                This permanently removes the customer and stops future scheduled
                reminders. Existing WhatsApp messages will remain in the inbox.
              </p>
            </>
          ) : modal === "Import CSV" ? (
            <>
              <p>
                Include name and phone columns. Matching phone numbers will
                update existing records.
              </p>
              <Field text="CSV file">
                <input required type="file" accept=".csv" name="file" />
              </Field>
            </>
          ) : modal === "Add customer" || mode === "edit" ? (
            <CustomerForm customer={mode === "edit" ? modal : undefined} />
          ) : modal.schedule ? (
            <>
              <Field
                text="WhatsApp service reminder date"
                name="nextServiceDate"
                type="date"
                optional
                value={modal.nextServiceDate?.slice(0, 10)}
              />
              <small>
                Send once on this date. Leave blank to use the regular service
                schedule. Past dates are skipped.
              </small>
              <ReminderLanguage value={modal.reminderLanguage} />
              {modal.optedOut ? (
                <p>This customer opted out. No reminder will be sent.</p>
              ) : (
                <label>
                  <input
                    type="checkbox"
                    name="serviceOptIn"
                    defaultChecked={modal.serviceOptIn}
                  />{" "}
                  Customer agreed to WhatsApp service reminders
                </label>
              )}
              <small>
                To +{modal.phone} ·{" "}
                {modal.vehicleModel || "Vehicle model missing"}
              </small>
            </>
          ) : (
            <>
              <Field
                text="Last completed service"
                name="lastServiceDate"
                type="date"
                value={modal.lastServiceDate?.slice(0, 10)}
              />
              <small>
                Recording service clears the saved reminder date and resets the
                next reminder to 90 days later.
              </small>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
function Library({ templates }) {
  const path = templates ? "/campaigns/templates?review=true" : "/campaigns";
  const [data, state, reload] = useData(path),
    [options, loading] = useData("/campaigns/templates");
  const [modal, show] = useState(null),
    [type, choose] = useState("MARKETING");
  const name = templates ? "template" : "campaign";
  async function save(f) {
    if (modal._id) await api.post("/campaigns/" + modal._id + "/run");
    else if (templates) await api.post(path, f);
    else
      await api.post(path, {
        name: f.name,
        type,
        template: f.template,
        filters: { vehicleModel: f.vehicleModel.trim() },
      });
    reload();
  }
  return (
    <>
      <div className="bar tools">
        <span />
        <button
          onClick={() => {
            choose("MARKETING");
            show("New " + name);
          }}
        >
          + New {name}
        </button>
      </div>
      {state ||
        (!data.length ? (
          <p>No {name}s yet.</p>
        ) : templates ? (
          <div className="tiles">
            {data.map((t) => (
              <section className="panel" key={t._id}>
                <small>
                  {title(t.category)}{" "}
                  {t.reviewStatus &&
                    "· Meta " + title(t.reviewStatus.replaceAll("_", " "))}
                </small>
                <h2>{t.name}</h2>
                <p>{t.body}</p>
              </section>
            ))}
          </div>
        ) : (
          <Table
            cols={["Campaign", "Status", "Total", "Sent", "Failed", "Action"]}
          >
            {data.map((c) => (
              <tr key={c._id}>
                <td data-label="Campaign">
                  <b>{c.name}</b>
                  <small>{title(c.type)}</small>
                </td>
                <td data-label="Status">{title(c.status)}</td>
                <td data-label="Total">{c.total}</td>
                <td data-label="Sent">{c.sent}</td>
                <td data-label="Failed">{c.failed}</td>
                <td data-label="Action">
                  {!["COMPLETED", "RUNNING"].includes(c.status) && (
                    <button onClick={() => show(c)}>Review</button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        ))}
      {modal && (
        <Dialog
          heading={modal.name || modal}
          close={() => show(null)}
          save={save}
          action={modal._id ? "Run campaign" : "Save"}
        >
          {modal._id ? (
            <>
              <p>
                Run this campaign for opted-in {title(modal.type).toLowerCase()}{" "}
                customers matching{" "}
                {modal.filters?.vehicleModel || "all vehicle models"}?
              </p>
              <b>{modal.template?.name}</b>
              <small>
                This can send real WhatsApp messages and incur charges.
              </small>
            </>
          ) : (
            <>
              <Field text="Name" name="name" />
              <Field text="Category">
                <select
                  name="category"
                  value={type}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="MARKETING">Marketing</option>
                  <option value="SERVICE">Service</option>
                  {templates && <option value="UTILITY">Utility</option>}
                </select>
              </Field>
              {templates ? (
                <>
                  <Field
                    text="Approved Meta template name"
                    name="metaTemplateName"
                  />
                  <Field text="Language code" name="language" value="en" />
                  <Field text="Message preview">
                    <textarea required name="body" rows="5" />
                  </Field>
                  <small>Saving here only adds a local template.</small>
                </>
              ) : (
                <>
                  {loading}
                  <Field text="Template">
                    <select key={type} name="template" required>
                      <option value="">Choose a template</option>
                      {options
                        ?.filter((t) => t.category === type)
                        .map((t) => (
                          <option key={t._id} value={t._id}>
                            {t.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field
                    text="Vehicle model (optional)"
                    name="vehicleModel"
                    optional
                  />
                  <small>
                    Leave blank for all models. Saving creates a draft.
                  </small>
                </>
              )}
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
