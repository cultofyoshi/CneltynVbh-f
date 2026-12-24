import com.cultofyoshi.paradox.BackupCipher;
import java.util.Arrays;
import javax.crypto.AEADBadTagException;

class BackupCheck {
    public static void main(String[] args) throws Exception {
        var codec = BackupCipher.INSTANCE;
        byte[] source = "{\"мысль\":\"Обещание\"}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var password = "пример для теста".toCharArray();
        // Synthetic empty backup produced by 1.6.3 (30) with the test password above.
        byte[] legacy = java.util.Base64.getDecoder().decode("UEFSQURPWDF2/ocJjisniucf8RrE9WTaFuFkbqTvBya6Zh8j2DJiEBrq7dDa0sxyjMPslsQeqjbFNrwnp97loIZbt0RNv7GVcC1Ig7pL1NzGzzlzG5x1eMnJkqFoX7GkhLaok/Lw0gwkwZRDy60zcWE4N1D8YrYkEiGWiok1Q5dKPYmExqo4BMyfD06u5idsXZdEMA2KEJUnKJ7XMHUunI3y04YWI7gbrb4Ta61baRmnEX7MgEx8I975AZs7urfV9z1MxiYD2swKCJtIasnX/IrufCsFmIUA8OxcL+dY/PTdGS7YD/y8RqeIQA5QlYyYn+fGuCeV2LqtOoy3Cf+SIG1LBvcOEmcwRcLfbaGKMF00LeKBD1OrNXY/TiPXjwiaFJtCRUKcWbCaBH8EzG0GFJcxoYJj");
        String plain = new String(codec.transform(legacy, password, false), java.nio.charset.StandardCharsets.UTF_8);
        if (!plain.startsWith("{\"format\":\"paradox-1\",\"groups\":[[],[],[],[],[]]")) throw new AssertionError("1.6.3 compatibility");
        for (byte[] invalid : new byte[][]{new byte[51], new byte[8*1024*1024+53]}) {
            try {
                codec.transform(invalid, password, false);
                throw new AssertionError("Invalid archive length accepted");
            } catch (IllegalArgumentException expected) {}
        }
        byte[] archive = codec.transform(source, password, true);
        if (!Arrays.equals(source, codec.transform(archive, password, false))) throw new AssertionError();
        try {
            codec.transform(archive, "другой пароль".toCharArray(), false);
            throw new AssertionError("Wrong password accepted");
        } catch (Exception e) { if (!(e instanceof AEADBadTagException)) throw e; }
        archive[archive.length - 1] ^= 1;
        try {
            codec.transform(archive, password, false);
            throw new AssertionError("Corruption accepted");
        } catch (Exception e) { if (!(e instanceof AEADBadTagException)) throw e; }
        System.out.println("1.6.3, sizes, roundtrip, wrong password, corruption OK");
    }
}
