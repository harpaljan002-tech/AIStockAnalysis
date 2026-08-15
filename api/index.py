# Vercel Serverless Function Entry Point
# This file exposes the Flask app from backend.py as a Vercel-compatible WSGI handler.

import sys
import os

# Add project root to Python path so we can import backend.py
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend import app

# Vercel's @vercel/python runtime automatically detects the 'app' variable
# and wraps it as a serverless WSGI handler.
