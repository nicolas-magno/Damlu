import Std
namespace Damlu.Succession

inductive Status where
  | draft | reported | verifying | confirmation | review | contestation
  | approved | pending | executed | disputed | revoked
  deriving DecidableEq

structure SuccessionState where
  status : Status
  percentages : List Nat
  active : Fin 3 → Bool
  signed : Fin 3 → Bool

def quorum (s : SuccessionState) : Prop :=
  ∃ i j, i ≠ j ∧ s.active i = true ∧ s.active j = true ∧
    s.signed i = true ∧ s.signed j = true

def canExecute (s : SuccessionState) : Prop :=
  s.status = .pending ∧ quorum s ∧ s.percentages.sum = 100

inductive Advance : Status → Status → Prop where
  | report : Advance .draft .reported
  | verify : Advance .reported .verifying
  | confirm : Advance .verifying .confirmation
  | review : Advance .confirmation .review
  | contest : Advance .review .contestation
  | approve : Advance .contestation .approved
  | prepare : Advance .approved .pending

theorem advance_not_executed {i j} (h : Advance i j) : j ≠ .executed := by
  cases h <;> decide

inductive Step (s : SuccessionState) : SuccessionState → Prop where
  | advance {next} : Advance s.status next → Step s { s with status := next }
  | amend (xs : List Nat) : s.status = .draft → xs.sum = 100 →
      Step s { s with percentages := xs }
  | sign (g : Fin 3) : s.status = .confirmation → s.active g = true → s.signed g = false →
      Step s { s with signed := fun i => if i = g then true else s.signed i }
  | dispute : s.status = .contestation → Step s { s with status := .disputed }
  | revoke : s.status ≠ .executed → Step s { s with status := .revoked }
  | execute : canExecute s → Step s { s with status := .executed }

theorem percentages_preserved {s t} (h : Step s t) (valid : s.percentages.sum = 100) :
    t.percentages.sum = 100 := by cases h <;> simp_all

theorem execution_requires_quorum {s t} (h : Step s t) (was : s.status ≠ .executed)
    (now : t.status = .executed) : quorum s := by
  cases h with
  | advance a => exact False.elim (advance_not_executed a now)
  | amend => exact False.elim (was now)
  | sign => exact False.elim (was now)
  | dispute => contradiction
  | revoke => contradiction
  | execute ready => exact ready.2.1

theorem disputed_blocks_execution (s : SuccessionState) :
    s.status = .disputed → ¬ canExecute s := by
  intro disputed ready
  have pending := ready.1
  rw [disputed] at pending
  contradiction
inductive Reachable : SuccessionState → Prop where
  | draft (xs : List Nat) (guardians : Fin 3 → Bool) : xs.sum = 100 →
      Reachable ⟨.draft, xs, guardians, fun _ => false⟩
  | step {s t} : Reachable s → Step s t → Reachable t

theorem allocations_total {s} (run : Reachable s) : s.percentages.sum = 100 := by
  induction run with
  | draft _ _ valid => exact valid
  | step _ transition ih => exact percentages_preserved transition ih

theorem disputed_no_execution_step {s t} (d : s.status = .disputed) (h : Step s t) :
    t.status ≠ .executed := by
  intro e
  cases h with
  | advance a => exact advance_not_executed a e
  | execute ready => exact disputed_blocks_execution s d ready
  | amend => simp_all
  | sign => simp_all
  | dispute => contradiction
  | revoke => contradiction
end Damlu.Succession
