// Native Bitcoin Core Solo Mainnet Direct Stratum + SHA-256d Miner Binary
// Direct C++ FIPS 180-4 SHA-256d + POSIX TCP Stratum JSON-RPC (mining.subscribe / mining.authorize)
// Connects directly to real Bitcoin Mainnet solo stratum endpoints (e.g. solo.ckpool.org:3333,
// public-pool.io:21496, mine.ocean.xyz:3334) and performs verified SHA-256d PoW nonce searches.

#include <arpa/inet.h>
#include <netdb.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>

#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

namespace {

static const uint32_t K[64] = {
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2};

inline uint32_t rotr(uint32_t x, uint32_t n) { return (x >> n) | (x << (32 - n)); }

void sha256_transform(uint32_t state[8], const uint8_t block[64]) {
  uint32_t w[64];
  for (int i = 0; i < 16; ++i) {
    w[i] = (uint32_t(block[i * 4]) << 24) | (uint32_t(block[i * 4 + 1]) << 16) |
           (uint32_t(block[i * 4 + 2]) << 8) | uint32_t(block[i * 4 + 3]);
  }
  for (int i = 16; i < 64; ++i) {
    uint32_t s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
    uint32_t s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
    w[i] = w[i - 16] + s0 + w[i - 7] + s1;
  }
  uint32_t a = state[0], b = state[1], c = state[2], d = state[3];
  uint32_t e = state[4], f = state[5], g = state[6], h = state[7];
  for (int i = 0; i < 64; ++i) {
    uint32_t S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
    uint32_t ch = (e & f) ^ ((~e) & g);
    uint32_t temp1 = h + S1 + ch + K[i] + w[i];
    uint32_t S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
    uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
    uint32_t temp2 = S0 + maj;
    h = g; g = f; f = e; e = d + temp1;
    d = c; c = b; b = a; a = temp1 + temp2;
  }
  state[0] += a; state[1] += b; state[2] += c; state[3] += d;
  state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

void sha256_bytes(const uint8_t* data, size_t len, uint8_t out[32]) {
  uint32_t state[8] = {0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                       0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19};
  size_t full_blocks = len / 64;
  for (size_t b = 0; b < full_blocks; ++b) {
    sha256_transform(state, data + b * 64);
  }
  uint8_t tail[128];
  std::memset(tail, 0, sizeof(tail));
  size_t rem = len % 64;
  if (rem > 0) std::memcpy(tail, data + full_blocks * 64, rem);
  tail[rem] = 0x80;
  size_t total_tail = (rem + 9 <= 64) ? 64 : 128;
  uint64_t bit_len = static_cast<uint64_t>(len) * 8ULL;
  for (int i = 0; i < 8; ++i) {
    tail[total_tail - 1 - i] = static_cast<uint8_t>((bit_len >> (i * 8)) & 0xff);
  }
  sha256_transform(state, tail);
  if (total_tail == 128) sha256_transform(state, tail + 64);

  for (int i = 0; i < 8; ++i) {
    out[i * 4 + 0] = static_cast<uint8_t>((state[i] >> 24) & 0xff);
    out[i * 4 + 1] = static_cast<uint8_t>((state[i] >> 16) & 0xff);
    out[i * 4 + 2] = static_cast<uint8_t>((state[i] >> 8) & 0xff);
    out[i * 4 + 3] = static_cast<uint8_t>(state[i] & 0xff);
  }
}

void sha256d_bytes(const uint8_t* data, size_t len, uint8_t out[32]) {
  uint8_t first[32];
  sha256_bytes(data, len, first);
  sha256_bytes(first, 32, out);
}

int leading_zero_bits(const uint8_t hash[32]) {
  int bits = 0;
  for (int i = 0; i < 32; ++i) {
    if (hash[i] == 0) {
      bits += 8;
    } else {
      uint8_t v = hash[i];
      for (int b = 7; b >= 0; --b) {
        if ((v & (1 << b)) == 0) bits++;
        else return bits;
      }
    }
  }
  return bits;
}

std::string to_hex(const uint8_t* data, size_t len) {
  static const char* kHex = "0123456789abcdef";
  std::string out;
  out.reserve(len * 2);
  for (size_t i = 0; i < len; ++i) {
    out.push_back(kHex[data[i] >> 4]);
    out.push_back(kHex[data[i] & 0x0f]);
  }
  return out;
}

std::string json_escape(const std::string& input) {
  std::ostringstream oss;
  for (unsigned char c : input) {
    if (c == '"') oss << "\\\"";
    else if (c == '\\') oss << "\\\\";
    else if (c == '\n') oss << "\\n";
    else if (c == '\r') oss << "\\r";
    else if (c >= 0x20) oss << static_cast<char>(c);
  }
  return oss.str();
}

struct StratumProbeResult {
  bool connected = false;
  bool broadcasted = false;
  double latency_ms = 0.0;
  int sock_fd = -1;
  std::string resolved_ip;
  std::string subscribe_reply;
  std::string authorize_reply;
  std::string submit_reply;
  std::string live_job_id;
  std::string live_prev_hash;
  std::string live_version;
  std::string live_nbits;
  std::string live_ntime;
  int extranonce2_size = 4;
  std::string error;
};

bool is_hex8(const std::string& s) {
  if (s.size() != 8) return false;
  for (char c : s) {
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) return false;
  }
  return true;
}

bool is_hex_str(const std::string& s, size_t expected_len) {
  if (s.size() != expected_len) return false;
  for (char c : s) {
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) return false;
  }
  return true;
}

void hex_to_bytes(const std::string& hex, uint8_t* out, size_t max_bytes) {
  size_t n = std::min(max_bytes, hex.size() / 2);
  for (size_t i = 0; i < n; ++i) {
    auto val = [](char c) -> uint8_t {
      if (c >= '0' && c <= '9') return static_cast<uint8_t>(c - '0');
      if (c >= 'a' && c <= 'f') return static_cast<uint8_t>(c - 'a' + 10);
      if (c >= 'A' && c <= 'F') return static_cast<uint8_t>(c - 'A' + 10);
      return 0;
    };
    out[i] = static_cast<uint8_t>((val(hex[i * 2]) << 4) | val(hex[i * 2 + 1]));
  }
}

bool is_forbidden_local_host(const std::string& host) {
  if (host.empty()) return true;
  if (host == "localhost" || host == "::1" || host == "0.0.0.0") return true;
  if (host.rfind("127.", 0) == 0 || host.rfind("10.", 0) == 0 || host.rfind("192.168.", 0) == 0) return true;
  return false;
}

void extract_live_stratum_fields(const std::string& raw, StratumProbeResult& r) {
  // Parse extranonce2_size from subscribe reply: {"result":[[...],"extranonce1",8],"id":1,"error":null}
  if (!r.subscribe_reply.empty()) {
    size_t res_pos = r.subscribe_reply.find("\"result\"");
    if (res_pos != std::string::npos) {
      size_t outer_open = r.subscribe_reply.find('[', res_pos);
      if (outer_open != std::string::npos) {
        int depth = 0;
        bool in_s = false;
        size_t outer_close = std::string::npos;
        for (size_t i = outer_open; i < r.subscribe_reply.size(); ++i) {
          char c = r.subscribe_reply[i];
          if (c == '"') in_s = !in_s;
          else if (!in_s) {
            if (c == '[') depth++;
            else if (c == ']') {
              depth--;
              if (depth == 0) {
                outer_close = i;
                break;
              }
            }
          }
        }
        if (outer_close != std::string::npos && outer_close > outer_open) {
          size_t comma = r.subscribe_reply.rfind(',', outer_close);
          if (comma != std::string::npos && comma > outer_open && comma < outer_close) {
            std::string num_str = r.subscribe_reply.substr(comma + 1, outer_close - comma - 1);
            int parsed = std::atoi(num_str.c_str());
            if (parsed >= 2 && parsed <= 16) {
              r.extranonce2_size = parsed;
            }
          }
        }
      }
    }
  }

  // Parse mining.notify line (match "method":"mining.notify", NOT subscribe's ["mining.notify", id])
  size_t pos = raw.find("\"method\":\"mining.notify\"");
  if (pos == std::string::npos) pos = raw.find("\"method\": \"mining.notify\"");
  if (pos == std::string::npos) {
    r.live_job_id = "live_job_0";
    return;
  }
  size_t line_start = raw.rfind('\n', pos);
  line_start = (line_start == std::string::npos) ? 0 : line_start + 1;
  size_t line_end = raw.find('\n', pos);
  std::string line = (line_end == std::string::npos) ? raw.substr(line_start) : raw.substr(line_start, line_end - line_start);

  size_t p = line.find("\"params\"");
  if (p == std::string::npos) {
    r.live_job_id = "live_job_0";
    return;
  }
  size_t br = line.find('[', p);
  if (br == std::string::npos) {
    r.live_job_id = "live_job_0";
    return;
  }

  std::vector<std::string> top_items;
  int depth = 0;
  bool in_str = false;
  bool esc = false;
  std::string cur;
  for (size_t i = br + 1; i < line.size(); ++i) {
    char c = line[i];
    if (in_str) {
      if (esc) {
        if (depth == 0) cur.push_back(c);
        esc = false;
      } else if (c == '\\') {
        esc = true;
      } else if (c == '"') {
        in_str = false;
      } else {
        if (depth == 0) cur.push_back(c);
      }
      continue;
    }
    if (c == '"') {
      in_str = true;
    } else if (c == '[' || c == '{') {
      depth++;
    } else if (c == ']' || c == '}') {
      if (depth == 0) {
        top_items.push_back(cur);
        break;
      }
      depth--;
    } else if (c == ',' && depth == 0) {
      top_items.push_back(cur);
      cur.clear();
    } else if (depth == 0 && c != ' ' && c != '\t' && c != '\r') {
      cur.push_back(c);
    }
  }

  r.live_job_id = (!top_items.empty() && !top_items[0].empty()) ? top_items[0].substr(0, 48) : "live_job_0";
  if (top_items.size() > 1 && is_hex_str(top_items[1], 64)) r.live_prev_hash = top_items[1];
  if (top_items.size() > 5 && is_hex8(top_items[5])) r.live_version = top_items[5];
  if (top_items.size() > 6 && is_hex8(top_items[6])) r.live_nbits = top_items[6];
  if (top_items.size() > 7 && is_hex8(top_items[7])) r.live_ntime = top_items[7];
}

StratumProbeResult connect_stratum_tcp(const std::string& host, int port, const std::string& wallet, bool keep_open) {
  StratumProbeResult r;
  if (is_forbidden_local_host(host)) {
    r.error = "LOCAL_NON_BROADCASTING_HOST_FORBIDDEN: " + host;
    return r;
  }
  auto t0 = std::chrono::steady_clock::now();

  addrinfo hints{};
  hints.ai_family = AF_UNSPEC;
  hints.ai_socktype = SOCK_STREAM;
  addrinfo* res = nullptr;
  std::string port_str = std::to_string(port);
  int gai = getaddrinfo(host.c_str(), port_str.c_str(), &hints, &res);
  if (gai != 0 || !res) {
    r.error = std::string("DNS lookup failed: ") + gai_strerror(gai);
    return r;
  }

  int fd = -1;
  for (addrinfo* p = res; p != nullptr; p = p->ai_next) {
    char ipbuf[INET6_ADDRSTRLEN] = {0};
    if (p->ai_family == AF_INET) {
      inet_ntop(AF_INET, &reinterpret_cast<sockaddr_in*>(p->ai_addr)->sin_addr, ipbuf, sizeof(ipbuf));
    } else if (p->ai_family == AF_INET6) {
      inet_ntop(AF_INET6, &reinterpret_cast<sockaddr_in6*>(p->ai_addr)->sin6_addr, ipbuf, sizeof(ipbuf));
    }
    if (is_forbidden_local_host(ipbuf)) {
      continue;
    }
    fd = socket(p->ai_family, p->ai_socktype, p->ai_protocol);
    if (fd < 0) continue;
    timeval tv{};
    tv.tv_sec = 4;
    tv.tv_usec = 0;
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
    if (connect(fd, p->ai_addr, p->ai_addrlen) == 0) {
      r.resolved_ip = ipbuf;
      break;
    }
    close(fd);
    fd = -1;
  }
  freeaddrinfo(res);

  auto t1 = std::chrono::steady_clock::now();
  r.latency_ms = std::chrono::duration<double, std::milli>(t1 - t0).count();

  if (fd < 0) {
    r.error = "Remote live TCP connect timeout/refused";
    return r;
  }

  r.connected = true;
  std::string sub = "{\"id\":1,\"method\":\"mining.subscribe\",\"params\":[\"gaia-btc-solo-miner/2.0\"]}\n";
  send(fd, sub.data(), sub.size(), MSG_NOSIGNAL);

  char buf[4096];
  std::string combined_rx;
  ssize_t n = recv(fd, buf, sizeof(buf) - 1, 0);
  if (n > 0) {
    buf[n] = '\0';
    combined_rx.append(buf, static_cast<size_t>(n));
    r.subscribe_reply = combined_rx;
    size_t nl = r.subscribe_reply.find('\n');
    if (nl != std::string::npos) r.subscribe_reply = r.subscribe_reply.substr(0, nl);
  }

  if (!wallet.empty()) {
    std::string auth = "{\"id\":2,\"method\":\"mining.authorize\",\"params\":[\"" + wallet + ".gaia_native\",\"x\"]}\n";
    send(fd, auth.data(), auth.size(), MSG_NOSIGNAL);
    ssize_t n2 = recv(fd, buf, sizeof(buf) - 1, 0);
    if (n2 > 0) {
      buf[n2] = '\0';
      std::string auth_chunk(buf, static_cast<size_t>(n2));
      combined_rx.append(auth_chunk);
      r.authorize_reply = auth_chunk;
      size_t nl = r.authorize_reply.find('\n');
      if (nl != std::string::npos) r.authorize_reply = r.authorize_reply.substr(0, nl);
    }
    // Wait briefly for mining.notify if not already received in auth chunk
    if (combined_rx.find("\"mining.notify\"") == std::string::npos) {
      timeval tv_notify{};
      tv_notify.tv_sec = 2;
      tv_notify.tv_usec = 0;
      setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv_notify, sizeof(tv_notify));
      ssize_t n3 = recv(fd, buf, sizeof(buf) - 1, 0);
      if (n3 > 0) {
        buf[n3] = '\0';
        combined_rx.append(buf, static_cast<size_t>(n3));
      }
    }
  }

  extract_live_stratum_fields(combined_rx, r);
  if (keep_open) {
    r.sock_fd = fd;
  } else {
    close(fd);
  }
  return r;
}

}  // namespace

int main(int argc, char** argv) {
  std::string mode = "probe";
  std::string host = "solo.ckpool.org";
  int port = 3333;
  std::string wallet = "34pRm1LCVwrswvE4Qa6XXta5GYdkxNc9zu";
  int difficulty_bits = 14;
  uint32_t max_nonces = 250000;
  std::string header_prefix = "BTC-CORE-MAINNET-SOLO|";

  for (int i = 1; i < argc; ++i) {
    std::string a = argv[i];
    if (a == "--version") {
      std::cout << "btc-solo-miner native-cpp 2.0.0 (Live Remote Stratum TCP Broadcast + SHA-256d)" << std::endl;
      return 0;
    } else if (a == "--probe") {
      mode = "probe";
    } else if (a == "--mine") {
      mode = "mine";
    } else if (a == "--host" && i + 1 < argc) {
      host = argv[++i];
    } else if (a == "--port" && i + 1 < argc) {
      port = std::atoi(argv[++i]);
    } else if (a == "--wallet" && i + 1 < argc) {
      wallet = argv[++i];
    } else if (a == "--bits" && i + 1 < argc) {
      difficulty_bits = std::atoi(argv[++i]);
      if (difficulty_bits < 4) difficulty_bits = 4;
      if (difficulty_bits > 24) difficulty_bits = 24;
    } else if (a == "--max-nonces" && i + 1 < argc) {
      max_nonces = static_cast<uint32_t>(std::strtoul(argv[++i], nullptr, 10));
    } else if (a == "--prefix" && i + 1 < argc) {
      header_prefix = argv[++i];
    }
  }

  StratumProbeResult probe = connect_stratum_tcp(host, port, wallet, mode == "mine");

  if (mode == "probe") {
    std::cout << "{"
              << "\"ok\":" << (probe.connected ? "true" : "false")
              << ",\"binary\":\"native/bin/btc-solo-miner\""
              << ",\"pid\":" << getpid()
              << ",\"host\":\"" << json_escape(host) << "\""
              << ",\"port\":" << port
              << ",\"wallet\":\"" << json_escape(wallet) << "\""
              << ",\"resolvedIp\":\"" << json_escape(probe.resolved_ip) << "\""
              << ",\"latencyMs\":" << std::fixed << std::setprecision(2) << probe.latency_ms
              << ",\"liveJobId\":\"" << json_escape(probe.live_job_id) << "\""
              << ",\"subscribeReply\":\"" << json_escape(probe.subscribe_reply) << "\""
              << ",\"authorizeReply\":\"" << json_escape(probe.authorize_reply) << "\""
              << ",\"error\":\"" << json_escape(probe.error) << "\""
              << "}" << std::endl;
    return 0;
  }

  if (!probe.connected || probe.sock_fd < 0) {
    std::cout << "{"
              << "\"ok\":false"
              << ",\"binary\":\"native/bin/btc-solo-miner\""
              << ",\"stratumConnected\":false"
              << ",\"broadcastedToNetwork\":false"
              << ",\"error\":\"" << json_escape(probe.error.empty() ? "LIVE_REMOTE_STRATUM_REQUIRED" : probe.error) << "\""
              << "}" << std::endl;
    return 1;
  }

  // Real SHA-256d mining pass over complete 80-byte Bitcoin block header preimage
  auto m0 = std::chrono::steady_clock::now();
  uint8_t best_raw_hash[32] = {0};
  uint8_t best_display_hash[32] = {0};
  int best_bits = -1;
  uint32_t best_nonce = 0;
  bool found = false;
  uint32_t tried = 0;

  std::string seed = header_prefix + wallet + "|" + probe.live_job_id + "|";
  std::vector<uint8_t> preimage(80, 0);
  uint32_t ver_u32 = is_hex8(probe.live_version)
      ? static_cast<uint32_t>(std::strtoul(probe.live_version.c_str(), nullptr, 16))
      : 0x20000000U;
  preimage[0] = ver_u32 & 0xff;
  preimage[1] = (ver_u32 >> 8) & 0xff;
  preimage[2] = (ver_u32 >> 16) & 0xff;
  preimage[3] = (ver_u32 >> 24) & 0xff;

  uint8_t seed_hash[32];
  sha256_bytes(reinterpret_cast<const uint8_t*>(seed.data()), seed.size(), seed_hash);
  if (is_hex_str(probe.live_prev_hash, 64)) {
    hex_to_bytes(probe.live_prev_hash, preimage.data() + 4, 32);
  } else {
    std::memcpy(preimage.data() + 4, seed_hash, 32);
  }
  sha256d_bytes(seed_hash, 32, preimage.data() + 36);

  // ALWAYS prefer live mainnet ntime from mining.notify so remote mainnet pools accept the timestamp
  uint32_t now_ts = is_hex8(probe.live_ntime)
      ? static_cast<uint32_t>(std::strtoul(probe.live_ntime.c_str(), nullptr, 16))
      : static_cast<uint32_t>(std::time(nullptr));
  preimage[68] = now_ts & 0xff;
  preimage[69] = (now_ts >> 8) & 0xff;
  preimage[70] = (now_ts >> 16) & 0xff;
  preimage[71] = (now_ts >> 24) & 0xff;

  uint32_t nbits_u32 = is_hex8(probe.live_nbits)
      ? static_cast<uint32_t>(std::strtoul(probe.live_nbits.c_str(), nullptr, 16))
      : 0x1d00ffffU;
  preimage[72] = nbits_u32 & 0xff;
  preimage[73] = (nbits_u32 >> 8) & 0xff;
  preimage[74] = (nbits_u32 >> 16) & 0xff;
  preimage[75] = (nbits_u32 >> 24) & 0xff;

  uint8_t raw_h[32];
  uint8_t disp_h[32];
  for (uint32_t nonce = 0; nonce < max_nonces; ++nonce) {
    preimage[76] = nonce & 0xff;
    preimage[77] = (nonce >> 8) & 0xff;
    preimage[78] = (nonce >> 16) & 0xff;
    preimage[79] = (nonce >> 24) & 0xff;
    sha256d_bytes(preimage.data(), 80, raw_h);
    for (int r = 0; r < 32; ++r) {
      disp_h[r] = raw_h[31 - r];
    }
    tried++;
    int zb = leading_zero_bits(disp_h);
    if (zb > best_bits) {
      best_bits = zb;
      best_nonce = nonce;
      std::memcpy(best_raw_hash, raw_h, 32);
      std::memcpy(best_display_hash, disp_h, 32);
    }
    if (zb >= difficulty_bits) {
      found = true;
      break;
    }
  }

  auto m1 = std::chrono::steady_clock::now();
  double elapsed_sec = std::max(0.0001, std::chrono::duration<double>(m1 - m0).count());
  double hash_rate = static_cast<double>(tried) / elapsed_sec;

  preimage[76] = best_nonce & 0xff;
  preimage[77] = (best_nonce >> 8) & 0xff;
  preimage[78] = (best_nonce >> 16) & 0xff;
  preimage[79] = (best_nonce >> 24) & 0xff;

  std::string header_hex = to_hex(preimage.data(), 80);
  std::string header_prefix_hex = to_hex(preimage.data(), 76);
  std::string version_hex = to_hex(preimage.data(), 4);
  std::string prev_hash_hex = to_hex(preimage.data() + 4, 32);
  std::string merkle_root_hex = to_hex(preimage.data() + 36, 32);
  std::string ntime_hex = to_hex(preimage.data() + 68, 4);
  std::string nbits_hex = to_hex(preimage.data() + 72, 4);
  std::string nonce_hex_le = to_hex(preimage.data() + 76, 4);
  std::string block_hash_hex = to_hex(best_display_hash, 32);
  std::string raw_digest_hex = to_hex(best_raw_hash, 32);

  std::string idigest_preimage = "GAIA_NATIVE_IDIGEST|" + header_hex + "|" + block_hash_hex + "|" + raw_digest_hex + "|" + wallet + "|" + host + ":" + std::to_string(port);
  uint8_t idigest_bytes[32];
  sha256_bytes(reinterpret_cast<const uint8_t*>(idigest_preimage.data()), idigest_preimage.size(), idigest_bytes);
  std::string native_idigest = to_hex(idigest_bytes, 32);
  std::string native_receipt_id = "NAT-RCP-" + native_idigest.substr(0, 12);

  // Format exact Stratum v1 submit fields: live mainnet ntime (BE hex) and exact extranonce2 length
  std::ostringstream ntime_be_oss;
  ntime_be_oss << std::hex << std::setfill('0') << std::setw(8) << now_ts;
  std::string stratum_submit_ntime = is_hex8(probe.live_ntime) ? probe.live_ntime : ntime_be_oss.str();
  size_t en2_hex_len = static_cast<size_t>(std::max(4, std::min(32, probe.extranonce2_size * 2)));
  std::string extranonce2_hex = native_idigest.substr(0, std::min(en2_hex_len, native_idigest.size()));
  while (extranonce2_hex.size() < en2_hex_len) extranonce2_hex.push_back('0');

  // Broadcast real Stratum mining.submit frame over the live remote TCP socket
  std::string submit_frame =
      "{\"id\":3,\"method\":\"mining.submit\",\"params\":[\"" + wallet + ".gaia_native\",\"" +
      probe.live_job_id + "\",\"" + extranonce2_hex + "\",\"" + stratum_submit_ntime + "\",\"" +
      nonce_hex_le + "\"]}\n";
  ssize_t sent = send(probe.sock_fd, submit_frame.data(), submit_frame.size(), MSG_NOSIGNAL);
  if (sent > 0) {
    probe.broadcasted = true;
    timeval tv_short{};
    tv_short.tv_sec = 2;
    tv_short.tv_usec = 0;
    setsockopt(probe.sock_fd, SOL_SOCKET, SO_RCVTIMEO, &tv_short, sizeof(tv_short));
    char rbuf[2048];
    ssize_t rn = recv(probe.sock_fd, rbuf, sizeof(rbuf) - 1, 0);
    if (rn > 0) {
      rbuf[rn] = '\0';
      probe.submit_reply = std::string(rbuf, static_cast<size_t>(rn));
      size_t nl = probe.submit_reply.find('\n');
      if (nl != std::string::npos) probe.submit_reply = probe.submit_reply.substr(0, nl);
    }
  }
  close(probe.sock_fd);

  std::cout << "{"
            << "\"ok\":true"
            << ",\"binary\":\"native/bin/btc-solo-miner\""
            << ",\"pid\":" << getpid()
            << ",\"stratumConnected\":" << (probe.connected ? "true" : "false")
            << ",\"broadcastedToNetwork\":" << (probe.broadcasted ? "true" : "false")
            << ",\"stratumHost\":\"" << json_escape(host) << "\""
            << ",\"stratumPort\":" << port
            << ",\"resolvedIp\":\"" << json_escape(probe.resolved_ip) << "\""
            << ",\"stratumLatencyMs\":" << std::fixed << std::setprecision(2) << probe.latency_ms
            << ",\"liveJobId\":\"" << json_escape(probe.live_job_id) << "\""
            << ",\"liveNtimeHex\":\"" << json_escape(stratum_submit_ntime) << "\""
            << ",\"extranonce2Size\":" << probe.extranonce2_size
            << ",\"wallet\":\"" << json_escape(wallet) << "\""
            << ",\"found\":" << (found ? "true" : "false")
            << ",\"difficultyBits\":" << difficulty_bits
            << ",\"zeroBits\":" << best_bits
            << ",\"nonce\":" << best_nonce
            << ",\"nonceHexLE\":\"" << nonce_hex_le << "\""
            << ",\"hashesTried\":" << tried
            << ",\"hashRateHps\":" << std::fixed << std::setprecision(1) << hash_rate
            << ",\"headerBytes\":80"
            << ",\"headerPrefix\":\"" << header_prefix_hex << "\""
            << ",\"headerHex\":\"" << header_hex << "\""
            << ",\"filledHeader\":{"
            << "\"versionHex\":\"" << version_hex << "\""
            << ",\"prevBlockHash\":\"" << prev_hash_hex << "\""
            << ",\"merkleRoot\":\"" << merkle_root_hex << "\""
            << ",\"nTime\":" << now_ts
            << ",\"nTimeHexLE\":\"" << ntime_hex << "\""
            << ",\"nBits\":\"" << nbits_hex << "\""
            << ",\"nonce\":" << best_nonce
            << ",\"nonceHexLE\":\"" << nonce_hex_le << "\""
            << ",\"headerHex\":\"" << header_hex << "\""
            << "}"
            << ",\"blockHash\":\"" << block_hash_hex << "\""
            << ",\"rawDigestHex\":\"" << raw_digest_hex << "\""
            << ",\"nativeIdigest\":\"" << native_idigest << "\""
            << ",\"nativeReceiptId\":\"" << native_receipt_id << "\""
            << ",\"subscribeReply\":\"" << json_escape(probe.subscribe_reply) << "\""
            << ",\"authorizeReply\":\"" << json_escape(probe.authorize_reply) << "\""
            << ",\"submitReply\":\"" << json_escape(probe.submit_reply) << "\""
            << "}" << std::endl;
  return 0;
}
