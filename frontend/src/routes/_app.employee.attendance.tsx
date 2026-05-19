import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, CheckCircle2, Clock, LogIn, LogOut } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/AuthContext";
import { api, type LeaveRequest, type LeaveStatus, type LeaveType } from "@/lib/api";
import { formatDateIST, formatDateTimeIST, formatMonthYearIST } from "@/lib/datetime";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/employee/attendance")({ component: AttendancePage });

function formatDuration(totalHours?: number | null) {
  const totalSeconds = Math.floor((totalHours ?? 0) * 3600);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatElapsed(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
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

function toDateKey(value: string | Date) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getNextMonthDays(targetMonth: string, totalDays: number) {
  const start = new Date(`${targetMonth}T00:00:00`);
  return Array.from({ length: totalDays }, (_, index) => {
    const day = new Date(start);
    day.setDate(index + 1);
    return {
      key: toDateKey(day),
      label: String(index + 1).padStart(2, "0"),
      weekday: day.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }),
    };
  });
}

function getPlanningDayClass(entry: LeaveRequest | undefined, isSelected: boolean) {
  if (entry?.status === "approved") return "border-green-500/50 bg-green-500/10 text-green-700";
  if (entry?.status === "rejected") return "border-red-500/50 bg-red-500/10 text-red-700";
  if (entry?.status === "pending") return "border-amber-500/50 bg-amber-500/10 text-amber-700";
  if (isSelected) return "border-primary bg-primary text-primary-foreground";
  return "border-border bg-background hover:bg-muted";
}

function AttendancePage() {
  const { isReady, user } = useAuth();
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const [workSummary, setWorkSummary] = useState("");
  const [completed, setCompleted] = useState(true);
  const [incompleteReason, setIncompleteReason] = useState("");
  const [selectedPlanningDays, setSelectedPlanningDays] = useState<string[]>([]);
  const [planningLeaveType, setPlanningLeaveType] = useState<LeaveType>("personal");
  const [planningReason, setPlanningReason] = useState("");

  const attendanceQuery = useQuery({
    queryKey: ["attendance", "me"],
    enabled: isReady && Boolean(user),
    queryFn: api.getMyAttendance,
    refetchInterval: 15000,
  });

  const leavesQuery = useQuery({
    queryKey: ["leaves", "me"],
    enabled: isReady && Boolean(user),
    queryFn: api.listMyLeaves,
  });

  const planningSheetQuery = useQuery({
    queryKey: ["leaves", "planning-sheet"],
    enabled: isReady && Boolean(user),
    queryFn: api.getLeavePlanningSheet,
  });

  const sessions = attendanceQuery.data?.items ?? [];
  const leaves = leavesQuery.data?.items ?? [];
  const planningSheet = planningSheetQuery.data;
  const planningEntries = planningSheet?.items ?? [];
  const planningEntriesByDate = useMemo(
    () => new Map(planningEntries.map((item) => [item.start_date, item])),
    [planningEntries],
  );
  const planningDays = useMemo(() => {
    if (!planningSheet) return [];
    return getNextMonthDays(planningSheet.target_month, planningSheet.days_in_target_month);
  }, [planningSheet]);
  const openSession = useMemo(() => sessions.find((session) => !session.check_out), [sessions]);
  const elapsed = openSession ? now - new Date(openSession.check_in).getTime() : 0;

  const checkInMutation = useMutation({
    mutationFn: () => api.checkIn(workSummary),
    onSuccess: () => {
      toast.success("Checked in for today");
      setWorkSummary("");
      void queryClient.invalidateQueries({ queryKey: ["attendance", "me"] });
      void queryClient.invalidateQueries({ queryKey: ["attendance", "admin"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to check in");
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: () => api.checkOut(completed, incompleteReason),
    onSuccess: () => {
      toast.success("Checked out successfully");
      setCompleted(true);
      setIncompleteReason("");
      void queryClient.invalidateQueries({ queryKey: ["attendance", "me"] });
      void queryClient.invalidateQueries({ queryKey: ["attendance", "admin"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to check out");
    },
  });

  const submitPlanningSheetMutation = useMutation({
    mutationFn: () =>
      api.submitLeavePlanningSheet(
        selectedPlanningDays.map((date) => ({
          date,
          leave_type: planningLeaveType,
          reason: planningReason,
        })),
      ),
    onSuccess: () => {
      toast.success("Next month leave sheet submitted");
      setSelectedPlanningDays([]);
      setPlanningReason("");
      setPlanningLeaveType("personal");
      void queryClient.invalidateQueries({ queryKey: ["leaves", "planning-sheet"] });
      void queryClient.invalidateQueries({ queryKey: ["leaves", "me"] });
      void queryClient.invalidateQueries({ queryKey: ["leaves", "all"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to submit leave sheet");
    },
  });

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const handleCheckIn = () => {
    if (!workSummary.trim()) {
      toast.error("Please write what you will be working on today");
      return;
    }
    checkInMutation.mutate();
  };

  const handleCheckOut = () => {
    if (!completed && !incompleteReason.trim()) {
      toast.error("Please explain why the work is not completed");
      return;
    }
    checkOutMutation.mutate();
  };

  const handlePlanningDayToggle = (dateKey: string) => {
    const existing = planningEntriesByDate.get(dateKey);
    if (existing && existing.status !== "pending") {
      return;
    }
    setSelectedPlanningDays((current) =>
      current.includes(dateKey) ? current.filter((item) => item !== dateKey) : [...current, dateKey].sort(),
    );
  };

  const submitPlanningSheet = () => {
    if (!planningSheet?.window_open) {
      toast.error("The next month leave sheet opens only from the 20th to the 24th IST.");
      return;
    }
    if (selectedPlanningDays.length === 0) {
      toast.error("Select at least one day in the next month sheet");
      return;
    }
    if (!planningReason.trim()) {
      toast.error("Please add a reason for the selected planned leaves");
      return;
    }
    submitPlanningSheetMutation.mutate();
  };

  return (
    <>
      <PageHeader title="Attendance" description="One check-in and one check-out per IST day, with a clear work log." />
      <Tabs defaultValue="attendance" className="space-y-4">
        <TabsList>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="leaves">Leaves</TabsTrigger>
        </TabsList>

        <TabsContent value="attendance" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
            <Card>
              <CardContent className="flex flex-col items-center gap-6 p-10 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Clock className="h-10 w-10" />
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Current status</div>
                  <Badge className={`mt-2 text-sm ${openSession ? "bg-green-500/15 text-green-700" : "bg-muted text-muted-foreground"}`}>
                    {openSession ? "Checked in" : "Checked out"}
                  </Badge>
                </div>
                <div className="font-mono text-5xl font-semibold tabular-nums">{formatElapsed(elapsed)}</div>
                {openSession ? (
                  <div className="w-full max-w-xl rounded-2xl border border-border bg-muted/30 p-5 text-left">
                    <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Today's work note</div>
                    <div className="mt-2 text-sm leading-7 text-foreground">{openSession.work_summary || "No note provided."}</div>
                  </div>
                ) : (
                  <div className="max-w-lg text-sm leading-7 text-muted-foreground">
                    Start your day by logging the main work you plan to complete. You can only mark attendance once per IST day.
                  </div>
                )}
              </CardContent>
            </Card>

            {!openSession ? (
              <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background">
                <CardHeader>
                  <CardTitle className="text-base">Check in for today</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="work-summary">What are you working on today?</Label>
                    <Textarea
                      id="work-summary"
                      rows={8}
                      value={workSummary}
                      onChange={(event) => setWorkSummary(event.target.value)}
                      placeholder="Example: Finish payroll API review, test employee onboarding flow, and prepare release notes."
                    />
                  </div>
                  <Button className="w-full" onClick={handleCheckIn} disabled={checkInMutation.isPending}>
                    <LogIn className="mr-2 h-4 w-4" />
                    Check in
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card className="border-amber-500/20 bg-gradient-to-br from-amber-500/5 via-background to-background">
                <CardHeader>
                  <CardTitle className="text-base">Finish today's update</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Is the planned work completed?</Label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setCompleted(true)}
                        className={`rounded-xl border px-4 py-3 text-sm font-medium transition ${completed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}
                      >
                        Yes, completed
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompleted(false)}
                        className={`rounded-xl border px-4 py-3 text-sm font-medium transition ${!completed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}
                      >
                        No, not yet
                      </button>
                    </div>
                  </div>
                  {!completed && (
                    <div className="space-y-1.5">
                      <Label htmlFor="incomplete-reason">Reason for incomplete work</Label>
                      <Textarea
                        id="incomplete-reason"
                        rows={5}
                        value={incompleteReason}
                        onChange={(event) => setIncompleteReason(event.target.value)}
                        placeholder="Example: Waiting for QA feedback, blocked by API dependency, or partial progress completed."
                      />
                    </div>
                  )}
                  <Button className="w-full" variant="destructive" onClick={handleCheckOut} disabled={checkOutMutation.isPending}>
                    <LogOut className="mr-2 h-4 w-4" />
                    Check out
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent sessions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {sessions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No attendance sessions recorded yet.</p>
              ) : (
                sessions.map((session) => (
                  <div key={session.id} className="rounded-2xl border border-border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">
                          {formatDateTimeIST(session.check_in)} {session.check_out ? `to ${formatDateTimeIST(session.check_out)}` : "to Active"}
                        </div>
                        <div className="mt-2 text-sm leading-7 text-muted-foreground">{session.work_summary || "No work note recorded."}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-sm text-foreground">
                          {session.check_out ? formatDuration(session.total_hours) : formatElapsed(now - new Date(session.check_in).getTime())}
                        </div>
                        {session.check_out && (
                          <Badge className={`mt-2 ${session.completed ? "bg-green-500/15 text-green-700" : "bg-amber-500/15 text-amber-700"}`}>
                            {session.completed ? "Completed" : "Not completed"}
                          </Badge>
                        )}
                      </div>
                    </div>
                    {session.incomplete_reason && (
                      <div className="mt-3 rounded-xl bg-muted/40 px-3 py-2 text-xs leading-6 text-muted-foreground">
                        Reason: {session.incomplete_reason}
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves" className="space-y-4">
          <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="h-4 w-4" />
                Next month leave sheet
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-2xl border border-border bg-background/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">{planningSheet?.target_month_label ?? "Upcoming month"}</div>
                    <div className="mt-1 text-sm text-muted-foreground">
                      Mark the days you plan to be on leave next month. Those dates go to admin for approval before they become approved leaves.
                    </div>
                  </div>
                  {planningSheet?.window_open ? (
                    <Badge className="bg-green-500/15 text-green-700">Sheet open now</Badge>
                  ) : (
                    <Badge className="bg-muted text-muted-foreground">Opens from 20th to 24th IST</Badge>
                  )}
                </div>
                {planningSheet && (
                  <div className="mt-3 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                    Submission window: {formatDateTimeIST(planningSheet.window_start)} to {formatDateTimeIST(planningSheet.window_end)}
                  </div>
                )}
              </div>

              {planningSheet ? (
                <>
                  {planningSheet.window_open ? (
                    <>
                      <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
                        {planningDays.map((day) => {
                          const entry = planningEntriesByDate.get(day.key);
                          const isSelected = selectedPlanningDays.includes(day.key);
                          return (
                            <button
                              key={day.key}
                              type="button"
                              onClick={() => handlePlanningDayToggle(day.key)}
                              className={`rounded-2xl border p-3 text-left transition ${getPlanningDayClass(entry, isSelected)}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="text-xs uppercase tracking-[0.16em] opacity-75">{day.weekday}</div>
                                  <div className="mt-1 text-lg font-semibold">{day.label}</div>
                                </div>
                                {entry?.status === "approved" ? <CheckCircle2 className="h-4 w-4" /> : null}
                              </div>
                              <div className="mt-2 text-xs capitalize opacity-80">
                                {entry ? `${entry.leave_type} | ${entry.status}` : isSelected ? "Selected" : "Available"}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
                        <div className="rounded-2xl border border-border bg-background/70 p-4">
                          <div className="text-sm font-medium">Selected days</div>
                          <div className="mt-2 text-sm text-muted-foreground">
                            {selectedPlanningDays.length === 0
                              ? `No ${planningSheet.target_month_label} leave days selected yet.`
                              : `${selectedPlanningDays.length} day(s) selected for ${planningSheet.target_month_label}.`}
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {selectedPlanningDays.map((date) => (
                              <Badge key={date} variant="secondary">
                                {formatDateIST(date)}
                              </Badge>
                            ))}
                          </div>
                        </div>

                        <div className="grid gap-4 md:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="planning-leave-type">Leave type</Label>
                            <Select value={planningLeaveType} onValueChange={(value) => setPlanningLeaveType(value as LeaveType)}>
                              <SelectTrigger id="planning-leave-type">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="personal">Personal</SelectItem>
                                <SelectItem value="emergency">Emergency</SelectItem>
                                <SelectItem value="trip">Trip</SelectItem>
                                <SelectItem value="medical">Medical</SelectItem>
                                <SelectItem value="other">Other</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="md:col-span-2 space-y-1.5">
                            <Label htmlFor="planning-reason">Reason for the selected days</Label>
                            <Textarea
                              id="planning-reason"
                              rows={4}
                              value={planningReason}
                              onChange={(event) => setPlanningReason(event.target.value)}
                              placeholder="Example: family event, medical review, or pre-planned trip."
                            />
                          </div>
                          <div className="md:col-span-2">
                            <Button onClick={submitPlanningSheet} disabled={submitPlanningSheetMutation.isPending}>
                              Submit next month leave sheet
                            </Button>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-border bg-background/70 p-6 text-sm leading-7 text-muted-foreground">
                      This sheet is available only from the 20th to the 24th of every month in IST. Come back during that
                      window to mark your planned leaves for {planningSheet.target_month_label}.
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  Loading the next month leave sheet...
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">My leave requests</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {leaves.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  No leave requests submitted yet.
                </div>
              ) : (
                leaves.map((leave) => (
                  <div key={leave.id} className="rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">
                          {formatDateIST(leave.start_date)} to {formatDateIST(leave.end_date)}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                          <span>{leave.leave_type}</span>
                          {leave.planning_month ? <span>Next month sheet: {formatMonthYearIST(leave.planning_month)}</span> : null}
                        </div>
                        <div className="mt-2 text-sm text-muted-foreground">{leave.reason}</div>
                      </div>
                      <Badge className={getLeaveBadgeClass(leave.status)}>{leave.status}</Badge>
                    </div>
                    {leave.review_comment && (
                      <div className="mt-3 text-xs text-muted-foreground">Admin note: {leave.review_comment}</div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
