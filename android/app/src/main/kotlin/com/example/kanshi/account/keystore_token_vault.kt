package com.example.kanshi.account

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.example.kanshi.core.PlatformTokenException
import com.example.kanshi.core.PlatformTokenVault
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private const val KEY_STORE_PROVIDER = "AndroidKeyStore"
private const val KEY_ALIAS = "anilist_access_token"
private const val CIPHER_TRANSFORMATION =
    "${KeyProperties.KEY_ALGORITHM_AES}/${KeyProperties.BLOCK_MODE_GCM}/${KeyProperties.ENCRYPTION_PADDING_NONE}"
private const val KEY_SIZE_BITS = 256
private const val INITIALIZATION_VECTOR_BYTES = 12
private const val AUTHENTICATION_TAG_BITS = 128

/**
 * Seals the AniList token with a key that never leaves the Android Keystore.
 * The sealed text holds the initialization vector, then the encrypted token.
 */
class KeystoreTokenVault : PlatformTokenVault {
    override fun sealToken(accessToken: String): String = refusing_key_store_failures {
        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, stored_key() ?: create_key())
        Base64.encodeToString(cipher.iv + cipher.doFinal(accessToken.toByteArray()), Base64.NO_WRAP)
    }

    override fun openToken(sealedAccessToken: String): String = refusing_key_store_failures {
        val key = stored_key() ?: throw PlatformTokenException.Unreadable("the key is gone")
        val sealed_bytes = Base64.decode(sealedAccessToken, Base64.NO_WRAP)
        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        val parameters = GCMParameterSpec(AUTHENTICATION_TAG_BITS, sealed_bytes, 0, INITIALIZATION_VECTOR_BYTES)
        cipher.init(Cipher.DECRYPT_MODE, key, parameters)
        val encrypted_length = sealed_bytes.size - INITIALIZATION_VECTOR_BYTES
        cipher.doFinal(sealed_bytes, INITIALIZATION_VECTOR_BYTES, encrypted_length).decodeToString()
    }

    private fun stored_key(): SecretKey? {
        val key_store = KeyStore.getInstance(KEY_STORE_PROVIDER).apply { load(null) }
        return key_store.getKey(KEY_ALIAS, null) as? SecretKey
    }

    private fun create_key(): SecretKey {
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEY_STORE_PROVIDER)
        val purposes = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        generator.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, purposes)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(KEY_SIZE_BITS)
                .build(),
        )
        return generator.generateKey()
    }
}

private fun <Result> refusing_key_store_failures(key_store_work: () -> Result): Result = try {
    key_store_work()
} catch (failure: GeneralSecurityException) {
    refuse_token(failure)
} catch (failure: IOException) {
    refuse_token(failure)
} catch (failure: IllegalArgumentException) {
    refuse_token(failure)
}

private fun refuse_token(failure: Exception): Nothing =
    throw PlatformTokenException.Unreadable(failure.toString()).apply { initCause(failure) }
