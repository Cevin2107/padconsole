import { useEffect, useState, type ReactNode } from "react";

export function LandscapeController({
  children,
  preparing,
  playing,
}: {
  children: ReactNode;
  preparing: boolean;
  playing: boolean;
}) {
  const [mobile, setMobile] = useState(
    () => matchMedia("(any-pointer: coarse)").matches,
  );
  const [landscape, setLandscape] = useState(
    () => matchMedia("(orientation: landscape)").matches,
  );
  const [fullscreen, setFullscreen] = useState(() =>
    Boolean(document.fullscreenElement),
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const touch = matchMedia("(any-pointer: coarse)");
    const orientation = matchMedia("(orientation: landscape)");
    const update = () => {
      setMobile(touch.matches);
      setLandscape(orientation.matches);
    };
    const fullscreenChange = () =>
      setFullscreen(Boolean(document.fullscreenElement));
    touch.addEventListener("change", update);
    orientation.addEventListener("change", update);
    document.addEventListener("fullscreenchange", fullscreenChange);
    update();
    return () => {
      touch.removeEventListener("change", update);
      orientation.removeEventListener("change", update);
      document.removeEventListener("fullscreenchange", fullscreenChange);
    };
  }, []);
  const canFullscreen =
    document.fullscreenEnabled &&
    typeof document.documentElement.requestFullscreen === "function";
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen({
          navigationUI: "hide",
        });
      }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  const rotate = mobile && !landscape;
  const fullscreenLabel = fullscreen
    ? "Thoát toàn màn hình"
    : "Bật toàn màn hình";
  const rotateGate = (
    <section className="controller-gate">
      <div className="controller-gate-content">
        <div className="gate-phone" aria-hidden="true" />
        <h1>Xoay ngang điện thoại</h1>
        <p>Cầm điện thoại theo chiều ngang để điều khiển.</p>
        <div className="rotate-help">
          <strong>Xoay rồi mà màn hình vẫn dọc?</strong>
          <p>
            Bật tự động xoay trên Android hoặc tắt khóa xoay dọc trên iPhone.
          </p>
        </div>
      </div>
    </section>
  );
  return (
    <>
      {(canFullscreen || fullscreen) && (
        <button
          className="secondary controller-fullscreen"
          data-playing={playing && !rotate}
          aria-label={fullscreenLabel}
          title={fullscreenLabel}
          onClick={toggleFullscreen}
        >
          <span aria-hidden="true">{fullscreen ? "↙" : "⛶"}</span>
        </button>
      )}
      {rotate && playing ? (
        rotateGate
      ) : (
        <>
          {preparing && mobile && (rotate || !fullscreen) && (
            <aside className="controller-prompt">
              {rotate ? (
                <h2>Xoay ngang điện thoại</h2>
              ) : canFullscreen && !failed ? (
                <button className="primary" onClick={toggleFullscreen}>
                  Chạm để bật toàn màn hình
                </button>
              ) : (
                <p>Bạn có thể chơi ngay trong trình duyệt.</p>
              )}
            </aside>
          )}
          {children}
        </>
      )}
      {failed && (
        <p className="controller-fullscreen-status" role="status">
          Trình duyệt không thể đổi chế độ toàn màn hình.
        </p>
      )}
    </>
  );
}
