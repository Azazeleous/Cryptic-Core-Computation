// Native Multi-Endpoint TCP / Stratum / Loopback Instance Prober Binary
// Verifies live TCP reachability & round-trip connect latency for registered mainnet
// Stratum servers, Bitcoin Core RPC, and dedicated Ollama loopback daemon.

#include <arpa/inet.h>
#include <netdb.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>

#include <chrono>
#include <cstdlib>
#include <cstring>
#include <iomanip>
#include <iostream>
#include <string>

int main(int argc, char** argv) {
  if (argc >= 2 && std::strcmp(argv[1], "--version") == 0) {
    std::cout << "stratum-relay-probe native-cpp 1.0.0 (POSIX TCP Prober)" << std::endl;
    return 0;
  }
  if (argc < 3) {
    std::cout << "{\"ok\":false,\"error\":\"Usage: stratum-relay-probe <host> <port>\"}" << std::endl;
    return 1;
  }

  std::string host = argv[1];
  int port = std::atoi(argv[2]);
  if (port <= 0 || port > 65535) {
    std::cout << "{\"ok\":false,\"error\":\"Invalid port\"}" << std::endl;
    return 1;
  }

  auto t0 = std::chrono::steady_clock::now();
  addrinfo hints{};
  hints.ai_family = AF_UNSPEC;
  hints.ai_socktype = SOCK_STREAM;
  addrinfo* res = nullptr;
  std::string port_str = std::to_string(port);
  int gai = getaddrinfo(host.c_str(), port_str.c_str(), &hints, &res);
  if (gai != 0 || !res) {
    std::cout << "{\"ok\":false,\"host\":\"" << host << "\",\"port\":" << port
              << ",\"error\":\"DNS: " << gai_strerror(gai) << "\"}" << std::endl;
    return 0;
  }

  bool ok = false;
  std::string ip;
  for (addrinfo* p = res; p != nullptr; p = p->ai_next) {
    int fd = socket(p->ai_family, p->ai_socktype, p->ai_protocol);
    if (fd < 0) continue;
    timeval tv{};
    tv.tv_sec = 3;
    tv.tv_usec = 0;
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
    if (connect(fd, p->ai_addr, p->ai_addrlen) == 0) {
      char buf[INET6_ADDRSTRLEN] = {0};
      if (p->ai_family == AF_INET) {
        inet_ntop(AF_INET, &reinterpret_cast<sockaddr_in*>(p->ai_addr)->sin_addr, buf, sizeof(buf));
      } else if (p->ai_family == AF_INET6) {
        inet_ntop(AF_INET6, &reinterpret_cast<sockaddr_in6*>(p->ai_addr)->sin6_addr, buf, sizeof(buf));
      }
      ip = buf;
      ok = true;
      close(fd);
      break;
    }
    close(fd);
  }
  freeaddrinfo(res);

  auto t1 = std::chrono::steady_clock::now();
  double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
  std::cout << "{\"ok\":" << (ok ? "true" : "false")
            << ",\"host\":\"" << host << "\",\"port\":" << port
            << ",\"resolvedIp\":\"" << ip << "\""
            << ",\"latencyMs\":" << std::fixed << std::setprecision(2) << ms
            << ",\"pid\":" << getpid() << "}" << std::endl;
  return 0;
}
