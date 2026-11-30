import type { Tile, TileUpdate } from "./types";

export class TileReplica {
  roundKey = -1;
  revision = -1;
  tiles: Tile[] = [];

  apply(packet: TileUpdate): "applied" | "ignored" | "gap" {
    if (
      packet.roundKey < this.roundKey ||
      (packet.roundKey === this.roundKey && packet.revision < this.revision)
    )
      return "ignored";
    if (packet.full) {
      this.roundKey = packet.roundKey;
      this.tiles = packet.tiles.slice();
    } else {
      if (packet.roundKey !== this.roundKey || packet.from !== this.revision)
        return "gap";
      for (const tile of packet.tiles) this.tiles[tile.id] = tile;
    }
    this.revision = packet.revision;
    return "applied";
  }
}
