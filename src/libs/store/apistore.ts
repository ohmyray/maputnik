import { emptyStyle, ensureStyleValidity, replaceAccessTokens, stripAccessTokens } from "../style";
import {format} from "@maplibre/maplibre-gl-style-spec";
import ReconnectingWebSocket from "reconnecting-websocket";
import type {IStyleStore, OnStyleChangedCallback, StyleSpecificationWithId} from "../definitions";
// MYGO-SEAM:begin loopback data plane
import { desktopRuntime } from "../../ext/runtime";
import { ensureMigrated } from "../../ext/migrate";
import { ensureProxyRules } from "../../ext/proxy";
// MYGO-SEAM:end

export type ApiStyleStoreOptions = {
  onLocalStyleChange?: OnStyleChangedCallback
};

export class ApiStyleStore implements IStyleStore {

  localUrl: string;
  websocketUrl: string;
  latestStyleId: string | undefined = undefined;
  onLocalStyleChange: OnStyleChangedCallback;
  requestHeaders: Record<string, string>;

  constructor(opts: ApiStyleStoreOptions) {
    this.onLocalStyleChange = opts.onLocalStyleChange || (() => {});
    // MYGO-SEAM:begin loopback data plane
    const runtime = desktopRuntime();
    if (runtime) {
      this.localUrl = `${runtime.apiBase}/api`;
      this.websocketUrl = `${runtime.apiBase.replace(/^http/, "ws")}/api/ws?token=${runtime.token}`;
      this.requestHeaders = { Authorization: `Bearer ${runtime.token}` };
    } else {
      const port = window.location.port;
      const host = "localhost";
      this.localUrl = `http://${host}:${port}`;
      this.websocketUrl = `ws://${host}:${port}/ws`;
      this.requestHeaders = {};
    }
    // MYGO-SEAM:end
    this.init = this.init.bind(this);
  }

  async init(): Promise<void> {
    try {
      // MYGO-SEAM:begin loopback data plane
      await ensureMigrated();
      // Rules must be known before the map requests its first tile.
      await ensureProxyRules();
      // MYGO-SEAM:end
      const response = await fetch(this.localUrl + "/styles", {
        mode: "cors",
        headers: this.requestHeaders,
      });
      const body = await response.json();
      const styleIds = body;
      // MYGO-SEAM:begin create the first style on an empty library
      if (styleIds.length === 0) {
        await this.createFirstStyle();
        this.latestStyleId = "default";
      } else {
        this.latestStyleId = styleIds[0];
      }
      // MYGO-SEAM:end
      this.notifyLocalChanges();
    } catch {
      throw new Error("Can not connect to style API");
    }
  }

  // MYGO-SEAM:begin loopback data plane
  private async createFirstStyle(): Promise<void> {
    const seed: StyleSpecificationWithId = { ...emptyStyle, id: "default" };
    const response = await fetch(this.localUrl + "/styles", {
      method: "POST",
      mode: "cors",
      headers: { ...this.requestHeaders, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ id: "default", style: seed }),
    });
    if (!response.ok) {
      throw new Error("Can not create the initial style");
    }
  }
  // MYGO-SEAM:end

  notifyLocalChanges() {
    const connection = new ReconnectingWebSocket(this.websocketUrl);
    connection.onmessage = e => {
      if(!e.data) return;
      console.log("Received style update from API");
      let parsedStyle = emptyStyle;
      try {
        parsedStyle = JSON.parse(e.data);
      } catch(err) {
        console.error(err);
      }
      const updatedStyle = ensureStyleValidity(parsedStyle);
      this.onLocalStyleChange(updatedStyle);
    };
  }

  async getLatestStyle(): Promise<StyleSpecificationWithId> {
    if(this.latestStyleId) {
      const response = await fetch(this.localUrl + "/styles/" + this.latestStyleId, {
        mode: "cors",
        headers: this.requestHeaders,
      });
      const body = await response.json();
      return ensureStyleValidity(body);
    } else {
      throw new Error("No latest style available. You need to init the api backend first.");
    }
  }

  // Save current style replacing previous version
  save(mapStyle: StyleSpecificationWithId) {
    const styleJSON = format(
      stripAccessTokens(
        replaceAccessTokens(mapStyle)
      )
    );

    const id = mapStyle.id;
    fetch(this.localUrl + "/styles/" + id, {
      method: "PUT",
      mode: "cors",
      headers: {
        ...this.requestHeaders,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: styleJSON
    })
      .catch(function(error) {
        if(error) console.error(error);
      });
    return mapStyle;
  }
}
