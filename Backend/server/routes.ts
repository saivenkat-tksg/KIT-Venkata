import type { Express } from "express";
import { type Server } from "http";
import { createProxyMiddleware } from "http-proxy-middleware";
import { spawn } from "child_process";
import path from "path";

const pyApiUrl = process.env.PY_API_URL || "http://127.0.0.1:8000";
const isDockerMode = process.env.DOCKER_MODE === "true";

function startPythonBackend() {
  if (isDockerMode) {
    console.log(`[docker] Python API running externally at ${pyApiUrl}`);
    return;
  }
  const isWindows = process.platform === "win32";
  // Resolve the project root (two levels up from Backend/server/) for the .venv path
  const projectRoot = path.resolve(import.meta.dirname, "..", "..");
  const pythonExe = isWindows
    ? path.join(projectRoot, ".venv", "Scripts", "python.exe")
    : path.join(projectRoot, ".venv", "bin", "python");
  // Run Python from Backend/ so uvicorn can find server_py as a package
  const backendDir = path.resolve(import.meta.dirname, "..");
  const pythonProcess = spawn(pythonExe, ["-m", "uvicorn", "server_py.main:app", "--host", "127.0.0.1", "--port", "8000"], {
    stdio: ["ignore", "inherit", "inherit"],
    cwd: backendDir,
  });

  pythonProcess.on("error", (err) => {
    console.error("Failed to start Python backend:", err.message);
  });

  pythonProcess.on("exit", (code) => {
    console.error(`Python backend exited with code ${code}, restarting in 3s...`);
    setTimeout(startPythonBackend, 3000);
  });

  return pythonProcess;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  startPythonBackend();

  app.use(
    createProxyMiddleware({
      target: pyApiUrl,
      changeOrigin: true,
      pathFilter: ["/api/**", "/uploads/**"],
      on: {
        error: (err: any, _req: any, res: any) => {
          console.error("Proxy error:", err.message);
          if (res && "writeHead" in res) {
            (res as any).writeHead(502, { "Content-Type": "application/json" });
            (res as any).end(JSON.stringify({ error: "Python backend unavailable" }));
          }
        },
      },
    })
  );

  return httpServer;
}
