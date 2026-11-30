import { Container, getContainer } from "@cloudflare/containers";

export class PartyArenaContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "15m";
}

export default {
  fetch(request, env) {
    const headers = new Headers(request.headers);
    headers.set("x-party-arena-public-origin", new URL(request.url).origin);
    return getContainer(env.PARTY_ARENA, "party-arena").fetch(
      new Request(request, { headers }),
    );
  },
};
