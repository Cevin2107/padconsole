import type { CSSProperties } from "react";

export function ModeSwitch({ role }: { role: "host" | "player" }) {
  return (
    <a className="mode-switch" href={role === "host" ? "/join" : "/?mode=host"}>
      {role === "host" ? "Chuyển sang tay cầm" : "Chuyển sang máy tính"}
    </a>
  );
}

export function Brand() {
  return (
    <b className="brand">
      <i aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </i>
      Party<span>Arena</span>
    </b>
  );
}

export function Avatar({
  id,
  className = "",
}: {
  id: number;
  className?: string;
}) {
  return (
    <span
      className={"arena-avatar " + className}
      style={{ "--avatar-row": ((id % 10) * 100) / 9 + "%" } as CSSProperties}
      aria-hidden="true"
    />
  );
}

export function Connection({
  online,
  children,
}: {
  online: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className="connection" data-online={online}>
      <i aria-hidden="true" />
      {children}
    </span>
  );
}
