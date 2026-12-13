"""Read-only Python SDK example. Optional dependency: mcp==2.3.0."""
import asyncio
import json
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main():
    server = Path(__file__).resolve().with_name("server.mjs")
    params = StdioServerParameters(command="node", args=[str(server)])
    async with stdio_client(params) as (reader, writer):
        async with ClientSession(reader, writer) as client:
            await client.discover()
            tools = (await client.list_tools()).tools
            print("MCP", client.protocol_version, [entry.name for entry in tools])
            for name, arguments in (
                ("inspect_listing", {"eventId": "127757"}),
                ("read_sessions", {"eventId": "127757"}),
                ("find_sessions", {"startAtOrAfter": "17:00", "mobility": True, "limit": 2}),
            ):
                reply = await client.call_tool(name, arguments)
                if reply.is_error or not reply.structured_content:
                    raise ValueError(f"Public read failed for {name}")
                print(name, json.dumps(reply.structured_content, ensure_ascii=False))


if __name__ == "__main__":
    asyncio.run(main())
