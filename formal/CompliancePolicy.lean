import Std
namespace Damlu.Policy

-- Calendar days since the start of the synthetic 2026 corpus. July 1 is day 181.
abbrev historical (day : Nat) := day < 181
abbrev current (day : Nat) := 181 ≤ day
def lockup (day : Nat) := if historical day then 60 else 30
def authorize (permit forbid : Bool) := permit && !forbid
def redeem (day held : Nat) (eligible blocked : Bool) :=
  authorize (eligible && decide (lockup day ≤ held)) blocked

theorem forbid_overrides (p : Bool) : authorize p true = false := by simp [authorize]
theorem disjoint_versions (day : Nat) : ¬ (historical day ∧ current day) := by
  unfold historical current
  omega
theorem historical_lockup {day} (h : historical day) : lockup day = 60 := by simp [lockup,h]
theorem current_lockup {day} (h : current day) : lockup day = 30 := by
  have old : ¬ historical day := fun x => disjoint_versions day ⟨x,h⟩
  simp [lockup,old]
example : redeem 181 20 true false = false := by decide
end Damlu.Policy
