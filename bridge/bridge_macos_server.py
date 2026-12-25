# macOS Server (Python) - bridge_macos_server.py
import asyncio
import websockets
import subprocess
import json

async def execute_system_command(command):
    """Execute shell commands safely"""
    try:
        process = await asyncio.create_subprocess_shell(
            command,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, stderr = await process.communicate()
        return {
            'success': process.returncode == 0,
            'stdout': stdout.decode(),
            'stderr': stderr.decode()
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

async def bridge_server(websocket, path):
    async for message in websocket:
        try:
            data = json.loads(message)
            if data.get('type') == 'command':
                result = await execute_system_command(data['command'])
                await websocket.send(json.dumps(result))
        except Exception as e:
            await websocket.send(json.dumps({'error': str(e)}))

if __name__ == '__main__':
    start_server = websockets.serve(bridge_server, '0.0.0.0', 8765)
    print('macOS Bridge WebSocket Server running on ws://0.0.0.0:8765')
    asyncio.get_event_loop().run_until_complete(start_server)
    asyncio.get_event_loop().run_forever()
