import { createFileRoute } from "@tanstack/react-router";
import { Cockpit } from "@/components/nav/cockpit";

export const Route = createFileRoute("/")({ component: Cockpit });
