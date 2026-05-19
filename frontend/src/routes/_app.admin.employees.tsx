import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/context/AuthContext";
import { api, getAvatarLabel, getTeamName, type DirectoryUser } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/admin/employees")({ component: EmployeesPage });

function EmployeesPage() {
  const { isReady, user } = useAuth();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<DirectoryUser | null>(null);
  const [form, setForm] = useState({ name: "", email: "", teamId: "__none__" });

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

  const employees = employeesQuery.data?.items ?? [];
  const teams = teamsQuery.data?.items ?? [];

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return employees;
    return employees.filter((employee) => {
      const teamName = getTeamName(employee.team_id, teams).toLowerCase();
      return (
        employee.name.toLowerCase().includes(search) ||
        employee.email.toLowerCase().includes(search) ||
        teamName.includes(search)
      );
    });
  }, [employees, query, teams]);

  const resetForm = () => {
    setEditing(null);
    setForm({ name: "", email: "", teamId: "__none__" });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      api.createEmployee({
        name: form.name,
        email: form.email,
        team_id: form.teamId === "__none__" ? null : form.teamId,
      }),
    onSuccess: (response) => {
      toast.success(`Employee created. Temporary password: ${response.generated_password}`);
      setOpen(false);
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["directory"] });
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to create employee");
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      api.updateEmployee(editing!.id, {
        name: form.name,
        email: form.email,
        team_id: form.teamId === "__none__" ? null : form.teamId,
      }),
    onSuccess: () => {
      toast.success("Employee updated");
      setOpen(false);
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["directory"] });
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update employee");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (employee: DirectoryUser) => api.updateEmployee(employee.id, { is_active: !employee.is_active }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["directory"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (employeeId: string) => api.deleteEmployee(employeeId),
    onSuccess: () => {
      toast.success("Employee removed");
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["directory"] });
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
  });

  const openCreate = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = (employee: DirectoryUser) => {
    setEditing(employee);
    setForm({
      name: employee.name,
      email: employee.email,
      teamId: employee.team_id ?? "__none__",
    });
    setOpen(true);
  };

  const save = () => {
    if (!form.name || !form.email) {
      toast.error("Name and email are required");
      return;
    }

    if (editing) {
      updateMutation.mutate();
      return;
    }

    createMutation.mutate();
  };

  return (
    <>
      <PageHeader
        title="Employees"
        description="Manage your workforce, roles, and team assignment."
        actions={
          <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
              setOpen(nextOpen);
              if (!nextOpen) resetForm();
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                New employee
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing ? "Edit employee" : "Create employee"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Name</Label>
                  <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Team</Label>
                  <Select value={form.teamId} onValueChange={(value) => setForm({ ...form, teamId: value })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Unassigned</SelectItem>
                      {teams.map((team) => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {!editing && (
                  <p className="text-xs text-muted-foreground">
                    The backend will generate a secure password and email it to the employee.
                  </p>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={save} disabled={createMutation.isPending || updateMutation.isPending}>
                  {editing ? "Save changes" : "Create"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />
      <Card className="p-4">
        <div className="relative mb-4 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search employees..." value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" />
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Team</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                    No employees match your search.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((employee) => (
                  <TableRow key={employee.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                          {getAvatarLabel(employee.name)}
                        </div>
                        <span className="font-medium">{employee.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{employee.email}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="capitalize">
                        {employee.role}
                      </Badge>
                    </TableCell>
                    <TableCell>{getTeamName(employee.team_id, teams)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Switch checked={employee.is_active} onCheckedChange={() => toggleMutation.mutate(employee)} />
                        <span className="text-xs capitalize text-muted-foreground">{employee.is_active ? "active" : "inactive"}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(employee)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => deleteMutation.mutate(employee.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </>
  );
}
