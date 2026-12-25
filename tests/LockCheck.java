import com.cultofyoshi.paradox.LockPolicy;

// JVM test of timing and URL acceptance. No simulated biometrics or personal data.
class LockCheck {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    public static void main(String[] args) {
        var policy = LockPolicy.INSTANCE;
        check(!policy.due(-1, null, 0, true));
        check(policy.due(0, null, 0, true));
        check(policy.due(0, 0L, 1, true));
        check(!policy.due(0, 0L, 1, false));
        for (int minutes : new int[]{1, 5, 15}) {
            long expires = 200 + minutes * 60_000L;
            check(policy.due(minutes, null, 0, true));
            check(!policy.due(minutes, 200L, expires - 1, true));
            check(policy.due(minutes, 200L, expires, true));
            check(policy.due(minutes, 200L, expires, false));
            check(policy.due(minutes, 200L, 199, true));
        }
        String url = "paradoxai://join/phone-test/" + "a".repeat(64);
        check(policy.validInvitation(url));
        check(!policy.validInvitation(url + "?other=1"));
        check(!policy.validInvitation(url.replace("phone-test", "example.org")));
        check(!policy.validInvitation(url.substring(1)));
        check(!policy.validInvitation(url.substring(0, url.length() - 1)));
        System.out.println("Lock timing and link format passed");
    }
}
