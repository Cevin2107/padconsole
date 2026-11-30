import { useEffect, useState, type ReactNode } from "react";

export function LandscapeController({ children }: { children: ReactNode }) {
  const [mobile, setMobile] = useState(
    () => matchMedia("(any-pointer: coarse)").matches,
  );
  const [landscape, setLandscape] = useState(
    () => matchMedia("(orientation: landscape)").matches,
  );
  const [fullscreen, setFullscreen] = useState(() =>
    Boolean(document.fullscreenElement),
  );
  const [inBrowser, setInBrowser] = useState(
    () => sessionStorage.getItem("arena.play-in-browser") === "1",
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
  if (!mobile || (landscape && (fullscreen || inBrowser)))
    return <>{children}</>;
  const canFullscreen =
    document.fullscreenEnabled &&
    typeof document.documentElement.requestFullscreen === "function";
  async function enter() {
    if (canFullscreen && !failed) {
      try {
        await document.documentElement.requestFullscreen({
          navigationUI: "hide",
        });
        return;
      } catch {
        setFailed(true);
        return;
      }
    }
    sessionStorage.setItem("arena.play-in-browser", "1");
    setInBrowser(true);
  }
  return (
    <div className="controller-gate">
      <div className="controller-gate-content">
        <div className="gate-phone" aria-hidden="true" />
        <h1>{landscape ? "Sẵn sàng chơi?" : "Xoay ngang điện thoại"}</h1>
        {landscape ? (
          <>
            <p>
              {canFullscreen && !failed
                ? "Chạm để bật toàn màn hình và mở tay cầm."
                : "Trình duyệt hiện không thể bật toàn màn hình. Bạn có thể chơi ở chế độ ngang."}
            </p>
            <button className="primary" onClick={enter}>
              {canFullscreen && !failed
                ? "Chạm để bật toàn màn hình"
                : "Chơi trong trình duyệt"}
            </button>
          </>
        ) : (
          <>
            <p>Cầm điện thoại theo chiều ngang để điều khiển.</p>
            <div className="rotate-help">
              <strong>Xoay rồi mà màn hình vẫn dọc?</strong>
              <p>
                Mở cài đặt nhanh của điện thoại. Bật tự động xoay trên Android
                hoặc tắt khóa xoay dọc trên iPhone.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
