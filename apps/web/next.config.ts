import type { NextConfig } from "next";

const gameServerUrl = (process.env.GAME_SERVER_URL ?? "http://127.0.0.1:4000").replace(/\/+$/, "");

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  transpilePackages: ["@bunker/shared"],
  async rewrites() {
    return [
      { source: "/api/rooms", destination: `${gameServerUrl}/rooms` },
      { source: "/api/rooms/:code", destination: `${gameServerUrl}/rooms/:code` },
      { source: "/api/health", destination: `${gameServerUrl}/health` },
      { source: "/api/socket.io", destination: `${gameServerUrl}/socket.io/` },
    ];
  },
};

export default config;
