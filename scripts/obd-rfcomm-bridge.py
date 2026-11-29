#!/usr/bin/env python3
"""Minimal zero-dependency WebSocket <-> Bluetooth RFCOMM bridge for Linux."""

import base64
import hashlib
import select
import socket
import struct
import sys

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
DEFAULT_MAC = "66:1E:31:10:39:76"
DEFAULT_PORT = 8765


def recv_ws_frame(sock: socket.socket) -> bytes | None:
    hdr = sock.recv(2)
    if len(hdr) < 2:
        return None
    opcode = hdr[0] & 0x0F
    if opcode == 0x8:  # Close
        return None
    masked = (hdr[1] & 0x80) != 0
    length = hdr[1] & 0x7F
    if length == 126:
        length = struct.unpack("!H", sock.recv(2))[0]
    elif length == 127:
        length = struct.unpack("!Q", sock.recv(8))[0]
    mask = sock.recv(4) if masked else b""
    payload = bytearray()
    while len(payload) < length:
        chunk = sock.recv(length - len(payload))
        if not chunk:
            return None
        payload.extend(chunk)
    if masked:
        for i in range(len(payload)):
            payload[i] ^= mask[i % 4]
    return bytes(payload)


def send_ws_frame(sock: socket.socket, data: bytes) -> None:
    header = bytearray([0x82])  # Binary frame
    n = len(data)
    if n < 126:
        header.append(n)
    elif n < 65536:
        header.extend(struct.pack("!BH", 126, n))
    else:
        header.extend(struct.pack("!BQ", 127, n))
    sock.sendall(bytes(header) + data)


def handshake(client: socket.socket) -> bool:
    req = client.recv(4096).decode("utf-8", errors="ignore")
    key = ""
    for line in req.split("\r\n"):
        if line.lower().startswith("sec-websocket-key:"):
            key = line.split(":", 1)[1].strip()
    if not key:
        return False
    accept = base64.b64encode(hashlib.sha1((key + WS_GUID).encode()).digest()).decode()
    client.sendall(
        (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
        ).encode()
    )
    return True


def main() -> None:
    mac = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_MAC
    channel = int(sys.argv[2]) if len(sys.argv) > 2 else 1

    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", DEFAULT_PORT))
    srv.listen(1)
    print(f"OBD2 RFCOMM bridge listening on ws://127.0.0.1:{DEFAULT_PORT} -> {mac} ch {channel}", flush=True)

    while True:
        client, _ = srv.accept()
        bt = None
        try:
            if not handshake(client):
                client.close()
                continue
            print(f"Browser connected. Opening RFCOMM to {mac}...", flush=True)
            bt = socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM)
            bt.connect((mac, channel))
            print("RFCOMM connected!", flush=True)

            while True:
                readable, _, _ = select.select([client, bt], [], [])
                if client in readable:
                    data = recv_ws_frame(client)
                    if data is None:
                        break
                    bt.sendall(data)
                if bt in readable:
                    chunk = bt.recv(1024)
                    if not chunk:
                        break
                    send_ws_frame(client, chunk)
        except Exception as exc:
            print(f"Bridge session ended: {exc}", flush=True)
        finally:
            if bt:
                bt.close()
            client.close()


if __name__ == "__main__":
    main()
