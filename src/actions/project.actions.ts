"use server";

import { db } from "@/lib/db";
import { projects, tickets } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { createProjectSchema } from "@/lib/validations/ticket.schema";

// Create project
export async function createProject(formData: FormData) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    if (!user.orgId) {
      return { success: false, error: "User must belong to an organization" };
    }

    const rawData = {
      name: formData.get("name"),
      slug: formData.get("slug") || formData.get("name")?.toString().toLowerCase().replace(/\s+/g, "-"),
    };

    const validated = createProjectSchema.safeParse(rawData);
    if (!validated.success) {
      return { success: false, error: validated.error.issues[0].message };
    }

    const newProjectResult = await db.insert(projects).values({
      name: validated.data.name,
      slug: validated.data.slug || validated.data.name.toLowerCase().replace(/\s+/g, "-"),
      orgId: user.orgId,
    }).returning();

    const newProject = Array.isArray(newProjectResult) ? newProjectResult[0] : newProjectResult;

    revalidatePath("/projects");

    return { success: true, project: newProject };
  } catch (error) {
    console.error("Failed to create project:", error);
    return { success: false, error: "Failed to create project" };
  }
}

// Get projects for current user's organization
export async function getProjects() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    if (!user.orgId) {
      return { success: false, error: "User must belong to an organization" };
    }

    const projectsList = await db.query.projects.findMany({
      where: eq(projects.orgId, user.orgId),
      with: {
        organization: {
          columns: { id: true, name: true },
        },
      },
      orderBy: [projects.createdAt],
    });

    return { success: true, projects: projectsList };
  } catch (error) {
    console.error("Failed to get projects:", error);
    return { success: false, error: "Failed to get projects", projects: [] };
  }
}

// Get single project
export async function getProjectById(projectId: string) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    const project = await db.query.projects.findFirst({
      where: and(eq(projects.id, projectId), eq(projects.orgId, user.orgId!)),
      with: {
        tickets: {
          with: {
            createdBy: {
              columns: { id: true, name: true, email: true },
            },
          },
        },
      },
    });

    if (!project) {
      return { success: false, error: "Project not found" };
    }

    return { success: true, project };
  } catch (error) {
    console.error("Failed to get project:", error);
    return { success: false, error: "Failed to get project" };
  }
}

// Update project
export async function updateProject(projectId: string, name: string) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    const [updatedProject] = await db.update(projects)
      .set({ name })
      .where(eq(projects.id, projectId))
      .returning();

    revalidatePath("/projects");

    return { success: true, project: updatedProject };
  } catch (error) {
    console.error("Failed to update project:", error);
    return { success: false, error: "Failed to update project" };
  }
}

// Delete project
export async function deleteProject(projectId: string) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    // Check if project has tickets
    const projectTickets = await db.query.tickets.findFirst({
      where: eq(tickets.projectId, projectId),
    });

    if (projectTickets) {
      return { success: false, error: "Cannot delete project with existing tickets" };
    }

    await db.delete(projects).where(eq(projects.id, projectId));

    revalidatePath("/projects");

    return { success: true };
  } catch (error) {
    console.error("Failed to delete project:", error);
    return { success: false, error: "Failed to delete project" };
  }
}

// Get users in organization (for assignment)
export async function getOrganizationUsers() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.orgId) {
      return { success: false, error: "Unauthorized" };
    }

    const { users: usersTable } = await import("@/lib/db/schema");
    const usersList = await db.query.users.findMany({
      where: eq(usersTable.orgId, user.orgId),
      columns: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    return { success: true, users: usersList };
  } catch (error) {
    console.error("Failed to get organization users:", error);
    return { success: false, error: "Failed to get organization users", users: [] };
  }
}
