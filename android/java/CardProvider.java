package com.lincolnrunatsa.scripturerun;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.util.Base64;
import java.io.*;
import java.util.UUID;

// The recipient gets read access only to the single card in the share intent.
public final class CardProvider extends ContentProvider {
    static Uri save(Context c, String png) throws IOException {
        byte[] data = Base64.decode(png, Base64.DEFAULT);
        if(data.length<8 || data[0]!=(byte)137 || data[1]!=80 || data[2]!=78 || data[3]!=71)
            throw new IOException("Invalid card");
        File dir=new File(c.getCacheDir(),"cards");
        if(!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot cache card");
        File[] old=dir.listFiles();
        if(old!=null) for(File file:old)
            if(file.lastModified()<System.currentTimeMillis()-86400000L) file.delete();
        File file=new File(dir,UUID.randomUUID()+".png");
        try(FileOutputStream out=new FileOutputStream(file)){out.write(data);}
        return Uri.parse("content://"+c.getPackageName()+".cards/"+file.getName());
    }
    private File file(Uri u) {
        String name=u.getLastPathSegment();
        if(name==null || !name.matches("[a-f0-9-]{36}\\.png")) throw new IllegalArgumentException();
        return new File(new File(getContext().getCacheDir(),"cards"),name);
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri u){return "image/png";}
    @Override public ParcelFileDescriptor openFile(Uri u,String mode) throws FileNotFoundException {
        if(!mode.equals("r")) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(u),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u,String[] cols,String where,String[] args,String sort) {
        if(cols==null) cols=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor result=new MatrixCursor(cols);
        MatrixCursor.RowBuilder row=result.newRow();
        for(String col:cols){
            if(OpenableColumns.DISPLAY_NAME.equals(col)) row.add("scripture-run-score.png");
            else if(OpenableColumns.SIZE.equals(col)) row.add(file(u).length());
            else row.add(null);
        }
        return result;
    }
    @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    @Override public int delete(Uri u,String s,String[] args){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues v,String s,String[] args){throw new UnsupportedOperationException();}
}
