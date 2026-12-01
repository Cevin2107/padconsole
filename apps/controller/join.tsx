import { useEffect, useState } from "react";
import { Avatar, Brand, ModeSwitch } from "../../packages/shared/chrome";
import { socket } from "../../packages/shared/client";

const avatarNames = [
  "Gấu",
  "Hổ",
  "Gấu trúc",
  "Mèo",
  "Ếch",
  "Sói",
  "Cáo",
  "Heo",
  "Thỏ",
  "Koala",
];
const codeLength = 5;
const normalizeCode = (value: string) =>
  value
    .toUpperCase()
    .replace(/[^A-Z2-9]/g, "")
    .slice(0, codeLength);

export function JoinRoom({
  hint,
  online,
  error,
  exitNotice,
}: {
  hint: string;
  online: boolean;
  error: string;
  exitNotice: string;
}) {
  const [code, setCode] = useState(() => normalizeCode(hint));
  const [name, setName] = useState(
    () => sessionStorage.getItem("arena.name") || "",
  );
  const [avatar, setAvatar] = useState(() => {
    const saved = Number(sessionStorage.getItem("arena.avatar"));
    return Number.isInteger(saved) && saved >= 0 && saved < avatarNames.length
      ? saved
      : 0;
  });
  const [check, setCheck] = useState<{
    code: string;
    status: "found" | "missing" | "offline";
  }>();
  const [retry, setRetry] = useState(0);
  const status =
    code.length !== codeLength
      ? "empty"
      : check?.code === code
        ? check.status
        : "checking";

  useEffect(() => {
    if (code.length !== codeLength) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await fetch(`/room/${code}/status`, {
          signal: abort.signal,
          cache: "no-store",
        });
        if (!abort.signal.aborted) {
          setCheck({
            code,
            status:
              result.status === 204
                ? "found"
                : result.status === 404
                  ? "missing"
                  : "offline",
          });
        }
      } catch {
        if (!abort.signal.aborted) setCheck({ code, status: "offline" });
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [code, retry]);

  const message = {
    empty: "Nhập 5 ký tự đang hiển thị trên màn hình chính.",
    checking: "Đang tìm phòng…",
    found: "Đã tìm thấy phòng.",
    missing: "Không tìm thấy phòng. Kiểm tra lại mã.",
    offline: "Chưa kiểm tra được phòng.",
  }[status];

  return (
    <main className="phone join-phone">
      <header className="topbar">
        <Brand />
        <ModeSwitch role="player" />
      </header>
      <div className="phone-intro">
        <h1>Vào đấu trường</h1>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (status !== "found" || !online || !name.trim()) return;
          sessionStorage.setItem("arena.name", name.trim());
          sessionStorage.setItem("arena.avatar", String(avatar));
          socket.emit("hello", {
            role: "player",
            code,
            name: name.trim(),
            avatar,
          });
        }}
      >
        <label className="room-code-label">
          Mã phòng
          <span className="room-code" data-status={status}>
            <input
              value={code}
              required
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="room-code-feedback"
              aria-invalid={status === "missing"}
              onChange={(event) => {
                const next = normalizeCode(event.target.value);
                if (next !== code) {
                  setCheck(undefined);
                  setCode(next);
                }
              }}
            />
            {Array.from({ length: codeLength }, (_, index) => (
              <span className="room-code-cell" key={index} aria-hidden="true">
                {code[index]}
              </span>
            ))}
          </span>
        </label>
        <p
          id="room-code-feedback"
          className="room-code-feedback"
          data-status={status}
          role="status"
        >
          {message}
        </p>
        {status === "offline" && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setCheck(undefined);
              setRetry(retry + 1);
            }}
          >
            Thử lại
          </button>
        )}
        {status === "found" && (
          <>
            <label>
              Tên người chơi
              <input
                value={name}
                required
                maxLength={20}
                autoComplete="nickname"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <fieldset className="avatar-picker">
              <legend>Chọn avatar</legend>
              <div className="avatar-options">
                {avatarNames.map((label, index) => (
                  <label key={label}>
                    <input
                      type="radio"
                      name="avatar"
                      checked={avatar === index}
                      onChange={() => setAvatar(index)}
                    />
                    <span>
                      <Avatar id={index} />
                      {label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <button className="primary wide" disabled={!online || !name.trim()}>
              Vào phòng
            </button>
          </>
        )}
      </form>
      {exitNotice && <p role="status" className="room-exit-notice">{exitNotice}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </main>
  );
}
