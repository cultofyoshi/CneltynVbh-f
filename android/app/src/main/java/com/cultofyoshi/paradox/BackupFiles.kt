package com.cultofyoshi.paradox

import android.app.Activity
import android.content.Intent
import android.text.InputType
import android.widget.EditText
import androidx.appcompat.app.AlertDialog
import android.view.WindowManager
import java.io.ByteArrayOutputStream

internal class BackupFiles {
    private var pending: ((android.net.Uri?) -> Unit)? = null
    fun picked(uri: android.net.Uri?) { val done=pending; pending=null; done?.invoke(uri) }

    @Suppress("DEPRECATION")
    fun open(activity:Activity, mode:String, text:String, finish:(String)->Unit) {
        if(pending!=null || mode !in listOf("save","load","export"))return finish("busy")
        val writing=mode!="load"
        val plain=mode=="export"
        val resolver=activity.contentResolver
        fun choose(pass:CharArray) {
            pending={ uri ->
                if(uri==null) { pass.fill(' '); finish("cancel") }
                else Thread {
                    val result=try {
                        if(writing) {
                            val raw=text.toByteArray()
                            require(raw.size<=BackupCipher.limit)
                            val bytes=if(plain)raw else BackupCipher.transform(raw,pass,true)
                            requireNotNull(resolver.openOutputStream(uri,"wt")).use { it.write(bytes) }
                            "ok"
                        } else {
                            val out=ByteArrayOutputStream()
                            requireNotNull(resolver.openInputStream(uri)).use { input ->
                                val buf=ByteArray(8192)
                                while(true) {
                                    val n=input.read(buf)
                                    if(n<0)break
                                    require(out.size()+n<=BackupCipher.limit+52)
                                    out.write(buf,0,n)
                                }
                            }
                            String(BackupCipher.transform(out.toByteArray(),pass,false),Charsets.UTF_8)
                        }
                    } catch(_:Exception){ "error" } finally { pass.fill(' ') }
                    activity.runOnUiThread { finish(result) }
                }.start()
            }
            val intent=Intent(if(writing) Intent.ACTION_CREATE_DOCUMENT else Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
            intent.type=if(!writing)"*/*" else if(plain)"text/plain" else "application/octet-stream"
            if(writing)intent.putExtra(Intent.EXTRA_TITLE,if(plain)"PARADOX.txt" else "PARADOX.pdx")
            try { activity.startActivityForResult(intent,1630) } catch(_:Exception){picked(null)}
        }
        if(plain)return choose(charArrayOf())
        if(android.os.Build.VERSION.SDK_INT<26)return finish("legacy")
        val field=EditText(activity)
        field.inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        val dialog=AlertDialog.Builder(activity).setTitle("Пароль резервной копии")
            .setMessage(if(writing)"От 10 символов. Сохрани пароль отдельно. Без него восстановление невозможно." else "Введи пароль и выбери файл .pdx.")
            .setView(field).setPositiveButton("Выбрать файл",null)
            .setNegativeButton("Отмена"){_,_->finish("cancel")}.setOnCancelListener{finish("cancel")}.create()
        dialog.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        dialog.show()
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            if(field.length()<10)field.error="Нужно хотя бы 10 символов"
            else {
                val pass=CharArray(field.length()){field.text[it]}
                field.text.clear()
                dialog.dismiss()
                choose(pass)
            }
        }
    }
}
