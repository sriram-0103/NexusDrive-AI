
from mcp.server import MCPServer


mcp = MCPServer("NexusDrive AI")


# Synthetic data for initial connection testing

TEST_MEMORY = {
    "project_name": "NexusDrive AI",
    "preferred_language": "Python",
    "preferred_explanation": "Simple and detailed",
    "verification_code": "NEXUS-MCP-829"
}


TEST_CHECKPOINT = {
    "checkpoint_id": 2,
    "project_name": "Inventory API",
    "objective": "Manage product records",
    "decisions": ["Python", "SQLite"],
    "completed_tasks": ["Database schema"],
    "pending_tasks": [
        "Authentication",
        "CRUD endpoints"
    ],
    "constraints": ["No external database"]
}


@mcp.tool()
def get_nexus_status() -> dict:
    """Check the NexusDrive MCP server status."""

    return {
        "system": "NexusDrive AI",
        "interface": "Obsidian",
        "mcp_status": "Connected",
        "mode": "Synthetic test",
        "physical_hardware": "Not connected",
        "live_vault_access": False
    }


@mcp.tool()
def get_test_memory() -> dict:
    """Retrieve synthetic NexusDrive memory for testing."""

    return {
        "source": "NexusDrive MCP test memory",
        "synthetic_data": True,
        "memory": TEST_MEMORY
    }


@mcp.tool()
def get_test_checkpoint(
    checkpoint_id: int
) -> dict:
    """Retrieve a synthetic task checkpoint by ID."""

    if checkpoint_id != 2:
        return {
            "error": "Checkpoint not found"
        }

    return {
        "source": "NexusDrive MCP test checkpoint",
        "synthetic_data": True,
        "checkpoint": TEST_CHECKPOINT
    }


if __name__ == "__main__":

    mcp.run()
