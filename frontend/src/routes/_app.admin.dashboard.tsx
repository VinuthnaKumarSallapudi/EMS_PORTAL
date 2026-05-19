import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarCheck, FolderKanban, UserCheck, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/AuthContext";
import { api, getStatusLabel, type LeaveStatus } from "@/lib/api";
import { formatDateIST, formatDateTimeIST, formatMonthYearIST } from "@/lib/datetime";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/admin/dashboard")({ component: AdminDashboard });

const PIE_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

function formatDuration(totalHours?: number | null) {
  const totalSeconds = Math.floor((totalHours ?? 0) * 3600);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getLeaveBadgeClass(status: LeaveStatus) {
  if (status === "approved") return "bg-green-500/15 text-green-700";
  if (status === "rejected") return "bg-red-500/15 text-red-700";
  return "bg-amber-500/15 text-amber-700";
}

function AdminDashboard() {
  const { isReady, user } = useAuth();
  const queryClient = useQueryClient();

  const employeesQuery = useQuery({
    queryKey: ["employees"],
    enabled: isReady && user?.role === "admin",
    queryFn: () => api.listEmployees(),
  });
  const teamsQuery = useQuery({
    queryKey: ["teams"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listTeams,
  });
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listProjects,
  });
  const announcementsQuery = useQuery({
    queryKey: ["announcements"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listAnnouncements,
  });
  const attendanceQuery = useQuery({
    queryKey: ["attendance", "admin"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.getAdminAttendance,
  });
  const leavesQuery = useQuery({
    queryKey: ["leaves", "all"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listLeaves,
  });

  const approveLeaveMutation = useMutation({
    mutationFn: (leaveId: string) => api.approveLeave(leaveId),
    onSuccess: () => {
      toast.success("Leave approved");
      void queryClient.invalidateQueries({ queryKey: ["leaves", "all"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to approve leave");
    },
  });

  const rejectLeaveMutation = useMutation({
    mutationFn: (leaveId: string) => api.rejectLeave(leaveId),
    onSuccess: () => {
      toast.success("Leave rejected");
      void queryClient.invalidateQueries({ queryKey: ["leaves", "all"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to reject leave");
    },
  });

  const employees = employeesQuery.data?.items ?? [];
  const teams = teamsQuery.data?.items ?? [];
  const projects = projectsQuery.data?.items ?? [];
  const announcements = announcementsQuery.data?.items ?? [];
  const attendance = attendanceQuery.data?.items ?? [];
  const leaves = leavesQuery.data?.items ?? [];

  const activeEmployees = employees.filter((employee) => employee.is_active);

  const teamData = useMemo(
    () =>
      teams.map((team) => ({
        name: team.name,
        employees: employees.filter((employee) => employee.team_id === team.id).length,
        projects: projects.filter((project) => project.team_id === team.id).length,
      })),
    [employees, projects, teams],
  );

  const projectStatusData = useMemo(() => {
    const buckets = new Map<string, number>();
    projects.forEach((project) => {
      const label = getStatusLabel(project.status);
      buckets.set(label, (buckets.get(label) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([name, value]) => ({ name, value }));
  }, [projects]);

  const pendingLeaves = leaves.filter((leave) => leave.status === "pending");

  return (
    <>
      <PageHeader title="Dashboard" description="Overview, attendance review, and leave approvals in one place." />
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="leaves">Verify leaves</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total employees" value={employees.length} icon={Users} trend={`${teams.length} active teams`} />
            <StatCard label="Active employees" value={activeEmployees.length} icon={UserCheck} trend={`${Math.max(employees.length - activeEmployees.length, 0)} inactive`} />
            <StatCard label="Projects" value={projects.length} icon={FolderKanban} trend={`${projects.filter((project) => project.status === "ongoing").length} ongoing`} />
            <StatCard label="Pending leaves" value={pendingLeaves.length} icon={CalendarCheck} trend={`${announcements.length} announcements`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Team distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={teamData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} />
                    <YAxis stroke="var(--muted-foreground)" fontSize={12} />
                    <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} />
                    <Bar dataKey="employees" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="projects" fill="var(--chart-3)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Project status</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={projectStatusData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={3}>
                      {projectStatusData.map((entry, index) => (
                        <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Latest announcements</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {announcements.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  No announcements have been posted yet.
                </div>
              ) : (
                announcements.slice(0, 4).map((announcement) => (
                  <div key={announcement.id} className="rounded-md border border-border p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-medium">{announcement.title}</div>
                      <div className="text-xs text-muted-foreground">{formatDateIST(announcement.created_at)}</div>
                    </div>
                    <div className="mt-1 text-sm text-muted-foreground">{announcement.message}</div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Employee attendance</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Check in</TableHead>
                    <TableHead>Check out</TableHead>
                    <TableHead>Work note</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Total hours</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attendance.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                        No attendance records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    attendance.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell>
                          <div className="font-medium">{record.employee_name}</div>
                          <div className="text-xs text-muted-foreground">{record.employee_email}</div>
                        </TableCell>
                        <TableCell>{formatDateTimeIST(record.check_in)}</TableCell>
                        <TableCell>{record.check_out ? formatDateTimeIST(record.check_out) : "Active"}</TableCell>
                        <TableCell className="max-w-sm text-sm text-muted-foreground">
                          <div>{record.work_summary || "No note recorded"}</div>
                          {record.incomplete_reason && <div className="mt-1 text-xs">Reason: {record.incomplete_reason}</div>}
                        </TableCell>
                        <TableCell>
                          {record.check_out ? (
                            <Badge className={record.completed ? "bg-green-500/15 text-green-700" : "bg-amber-500/15 text-amber-700"}>
                              {record.completed ? "Completed" : "Not completed"}
                            </Badge>
                          ) : (
                            <Badge className="bg-blue-500/15 text-blue-700">In progress</Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono">{record.check_out ? formatDuration(record.total_hours) : "Running"}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Leave requests</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {leaves.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                        No leave requests found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    leaves.map((leave) => (
                      <TableRow key={leave.id}>
                        <TableCell>
                          <div className="font-medium">{leave.employee_name}</div>
                          <div className="text-xs text-muted-foreground">{leave.employee_email}</div>
                        </TableCell>
                        <TableCell>
                          {formatDateIST(leave.start_date)} to {formatDateIST(leave.end_date)}
                        </TableCell>
                        <TableCell>
                          {leave.planning_month ? (
                            <Badge variant="secondary">Next month sheet: {formatMonthYearIST(leave.planning_month)}</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Regular request</span>
                          )}
                        </TableCell>
                        <TableCell className="capitalize">{leave.leave_type}</TableCell>
                        <TableCell className="max-w-sm text-sm text-muted-foreground">{leave.reason}</TableCell>
                        <TableCell>
                          <Badge className={getLeaveBadgeClass(leave.status)}>{leave.status}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {leave.status === "pending" ? (
                            <div className="flex justify-end gap-2">
                              <Button size="sm" onClick={() => approveLeaveMutation.mutate(leave.id)} disabled={approveLeaveMutation.isPending || rejectLeaveMutation.isPending}>
                                Approve
                              </Button>
                              <Button size="sm" variant="destructive" onClick={() => rejectLeaveMutation.mutate(leave.id)} disabled={approveLeaveMutation.isPending || rejectLeaveMutation.isPending}>
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {leave.reviewed_at ? `Reviewed ${formatDateIST(leave.reviewed_at)}` : "Reviewed"}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
