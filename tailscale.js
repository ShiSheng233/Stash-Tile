// Stash Tile — Tailscale 设备列表
//
// 配置示例（添加到 Stash 配置文件）：
//
// tiles:
//   - name: tailscale
//     title: Tailscale 设备
//     interval: 60
//     argument: 'tskey-api-xxxxxxxxxxxx'   # 填写你的 Tailscale API Token
//
// script-providers:
//   tailscale:
//     url: https://raw.githubusercontent.com/<你的仓库>/main/tailscale.js
//     interval: 86400

const CACHE_KEY = "tailscale_devices_cache";
const ONLINE_THRESHOLD_MS = 5 * 60 * 1000;

const token = $argument;

if (!token) {
  $done({
    title: "Tailscale",
    content: "⚠️ 未配置 API Token\n请在 argument 字段填写 Tailscale API Token",
  });
  return;
}

$httpClient.get(
  {
    url: "https://api.tailscale.com/api/v2/tailnet/-/devices",
    headers: {
      Authorization: "Bearer " + token,
    },
  },
  function (error, response, data) {
    if (error || response.status !== 200) {
      const cached = $persistentStore.read(CACHE_KEY);
      if (cached) {
        try {
          const devices = JSON.parse(cached);
          $done({
            title: "Tailscale（缓存）",
            content: formatDevices(devices) + "\n\n⚠️ 加载失败，显示缓存数据",
          });
        } catch (_) {
          $done({
            title: "Tailscale",
            content: "⚠️ 加载失败且无缓存数据",
          });
        }
      } else {
        $done({
          title: "Tailscale",
          content: "⚠️ 加载失败：" + (error || "HTTP " + response.status),
        });
      }
      return;
    }

    let devices;
    try {
      devices = JSON.parse(data).devices || [];
    } catch (_) {
      $done({ title: "Tailscale", content: "⚠️ 响应解析失败" });
      return;
    }

    $persistentStore.write(CACHE_KEY, JSON.stringify(devices));

    $done({
      title: "Tailscale",
      content: formatDevices(devices),
    });
  }
);

function formatDevices(devices) {
  if (devices.length === 0) {
    return "（无设备）";
  }

  const now = Date.now();
  let onlineCount = 0;
  const lines = [];

  devices.forEach(function (device) {
    const lastSeen = new Date(device.lastSeen).getTime();
    const isOnline = now - lastSeen < ONLINE_THRESHOLD_MS;
    if (isOnline) onlineCount++;

    const indicator = isOnline ? "●" : "○";
    const ipv4 = (device.addresses || []).find(function (a) {
      return a.indexOf(":") === -1;
    });

    lines.push(
      indicator +
        " " +
        device.name +
        "\n  " +
        (ipv4 || "—") +
        "  " +
        (isOnline ? "在线" : "离线")
    );
  });

  lines.push("\n共 " + devices.length + " 台设备 · " + onlineCount + " 在线");

  return lines.join("\n\n");
}
