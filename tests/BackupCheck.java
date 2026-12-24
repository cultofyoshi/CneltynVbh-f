import com.cultofyoshi.paradox.BackupCipher;
import java.util.Arrays;
import javax.crypto.AEADBadTagException;

class BackupCheck {
    public static void main(String[] args) throws Exception {
        var codec = BackupCipher.INSTANCE;
        byte[] source = "{\"мысль\":\"Обещание\"}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var password = "пример для теста".toCharArray();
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
        System.out.println("Roundtrip, wrong password, corruption OK");
    }
}
